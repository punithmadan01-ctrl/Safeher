import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { runSafetyAssistant } from './server/ai.ts';
import { fetchNearbyEmergencyServices, geocodeLocation, reverseGeocodeLocation } from './server/nearby.ts';
import { isSmsGatewayConfigured, isWhatsAppGatewayConfigured, sendSms, sendWhatsApp } from './server/sms.ts';
import { isTelegramConfigured, sendTelegramAlert } from './server/telegram.ts';
import { isDiscordConfigured, sendDiscordAlert } from './server/discord.ts';
import {
  approximateCoord,
  buildSosMessage,
  checkDuplicateReport,
  generateId,
  generateIncidentCode,
  generateShareToken,
  hashPassword,
  logAudit,
  readDb,
  saveDb,
  toSafeUser,
  verifyPassword,
  type UserRecord,
} from './server/db.ts';
import type { EmergencyIncident, Journey, NotificationLog, ReportCategory, ReportStatus } from './src/types.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

app.use(express.json({ limit: '10mb' }));

// Basic security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple in-memory rate limiter for auth & SOS endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'local';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }
    bucket.count += 1;
    next();
  };
}

interface AuthedRequest extends Request {
  user?: UserRecord;
  sessionToken?: string;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').map((c) => c.trim());
    for (const c of cookies) {
      if (c.startsWith('safeher_session=')) {
        return decodeURIComponent(c.slice('safeher_session='.length));
      }
    }
  }
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  const db = readDb();
  const session = db.sessions.find((s) => s.token === token);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    if (session) {
      db.sessions = db.sessions.filter((s) => s.token !== token);
      saveDb(db);
    }
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || !user.isActive) {
    return res.status(401).json({ error: 'Account not found or inactive.' });
  }
  if (user.isSuspended) {
    return res.status(403).json({ error: 'This account is suspended. Contact administrator.' });
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator privileges required.' });
    }
    next();
  });
}

function setSessionCookie(res: Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `safeher_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  );
}

function clearSessionCookie(res: Response) {
  res.setHeader('Set-Cookie', 'safeher_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function hydrateJourney(db: ReturnType<typeof readDb>, j: Omit<Journey, 'contactIds' | 'contacts'>): Journey {
  const contactIds = db.journeyContacts.filter((jc) => jc.journeyId === j.id).map((jc) => jc.contactId);
  const contacts = db.emergencyContacts
    .filter((c) => contactIds.includes(c.id))
    .map((c) => ({ id: c.id, name: c.name, phone: c.phone, relationship: c.relationship }));
  return { ...j, contactIds, contacts };
}

function hydrateIncident(
  db: ReturnType<typeof readDb>,
  inc: EmergencyIncident,
  includeUser = false,
  includeLocations = false,
): EmergencyIncident {
  const owner = db.users.find((u) => u.id === inc.userId);
  return {
    ...inc,
    userName: includeUser ? owner?.fullName || 'Unknown' : undefined,
    userPhone: includeUser ? owner?.phone || '' : undefined,
    acknowledgements: db.contactAcknowledgements.filter((a) => a.emergencyId === inc.id),
    notifications: db.notificationLogs.filter((n) => n.emergencyId === inc.id),
    locations: includeLocations
      ? db.locationLogs.filter((l) => l.emergencyId === inc.id).slice(-50)
      : undefined,
  };
}

function createInAppNotification(
  db: ReturnType<typeof readDb>,
  userId: string,
  title: string,
  body: string,
  type: 'sos' | 'journey' | 'report' | 'contact' | 'system' | 'safety',
  relatedId: string | null = null,
) {
  db.userNotifications.unshift({
    id: generateId('unot'),
    userId,
    title,
    body,
    type,
    relatedId,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const phoneRegex = /^[+]?[\d\s\-()]{8,18}$/;

// ==================== PUBLIC ROUTES ====================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/public/overview', (_req, res) => {
  const db = readDb();
  res.json({
    guidelinesCount: db.safetyGuidelines.filter((g) => g.isPublished).length,
    verifiedCommunityReportsCount: db.safetyReports.filter((r) => r.status === 'verified' || r.status === 'resolved').length,
    emergencyHelpline: db.systemSettings.emergencyHelplineNumber,
    womenHelpline: db.systemSettings.womenHelplineNumber,
    allowCommunityMap: db.systemSettings.allowCommunityMap,
  });
});

app.get('/api/public/guidelines', (_req, res) => {
  const db = readDb();
  res.json({ guidelines: db.safetyGuidelines.filter((g) => g.isPublished) });
});

app.get('/api/public/community-reports', (req, res) => {
  const db = readDb();
  if (!db.systemSettings.allowCommunityMap) {
    return res.json({ reports: [] });
  }
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const days = typeof req.query.days === 'string' ? Number(req.query.days) : 0;
  const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;

  const reports = db.safetyReports
    .filter((r) => r.status === 'verified' || r.status === 'resolved')
    .filter((r) => (!category || category === 'All' ? true : r.category === category))
    .filter((r) => (cutoff > 0 ? new Date(r.incidentDate).getTime() >= cutoff : true))
    .map((r) => ({
      id: r.id,
      category: r.category,
      areaName: r.areaName,
      city: r.city,
      description: r.description,
      incidentDate: r.incidentDate,
      approximateLat: r.approximateLat,
      approximateLng: r.approximateLng,
      status: r.status,
      createdAt: r.createdAt,
    }));

  res.json({ reports });
});

app.get('/api/public/heatmap', (req, res) => {
  const db = readDb();
  if (!db.systemSettings.allowCommunityMap) {
    return res.json({ zones: [] });
  }
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const days = typeof req.query.days === 'string' ? Number(req.query.days) : 0;
  const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;

  const filtered = db.safetyReports
    .filter((r) => (r.status === 'verified' || r.status === 'resolved') && r.approximateLat !== null && r.approximateLng !== null)
    .filter((r) => (!category || category === 'All' ? true : r.category === category))
    .filter((r) => (cutoff > 0 ? new Date(r.incidentDate).getTime() >= cutoff : true));

  const clusters = new Map<
    string,
    {
      id: string;
      lat: number;
      lng: number;
      areaName: string;
      city: string;
      reportCount: number;
      categories: Set<string>;
      latestDate: string;
      descriptions: string[];
    }
  >();

  for (const r of filtered) {
    const key = `${r.approximateLat!.toFixed(3)}:${r.approximateLng!.toFixed(3)}`;
    const existing = clusters.get(key);
    if (!existing) {
      clusters.set(key, {
        id: `zone_${r.id}`,
        lat: r.approximateLat!,
        lng: r.approximateLng!,
        areaName: r.areaName,
        city: r.city,
        reportCount: 1,
        categories: new Set([r.category]),
        latestDate: r.incidentDate,
        descriptions: [r.description],
      });
    } else {
      existing.reportCount += 1;
      existing.categories.add(r.category);
      if (r.incidentDate > existing.latestDate) existing.latestDate = r.incidentDate;
      if (existing.descriptions.length < 3) existing.descriptions.push(r.description);
    }
  }

  const zones = Array.from(clusters.values()).map((z) => ({
    id: z.id,
    lat: z.lat,
    lng: z.lng,
    areaName: z.areaName,
    city: z.city,
    reportCount: z.reportCount,
    level: z.reportCount >= 2 ? 'high' : 'moderate',
    categories: Array.from(z.categories),
    latestDate: z.latestDate,
    descriptions: z.descriptions,
  }));

  res.json({ zones, disclaimer: 'Community reports are unverified awareness indicators and not official crime statistics. No reports does not mean an area is safe.' });
});

app.post('/api/public/contact', rateLimit('contact', 10, 60000), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    subject: z.string().trim().min(3).max(140),
    message: z.string().trim().min(10).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid inquiry fields.' });
  }
  const db = readDb();
  const item = {
    id: generateId('fb'),
    userId: null,
    name: parsed.data.name,
    email: parsed.data.email,
    subject: parsed.data.subject,
    message: parsed.data.message,
    category: 'contact_inquiry' as const,
    status: 'new' as const,
    adminReply: '',
    createdAt: new Date().toISOString(),
  };
  db.feedbacks.unshift(item);
  saveDb(db);
  res.status(201).json({ inquiry: item, message: 'Inquiry submitted. Our team will review it.' });
});

// ==================== AUTH ROUTES ====================

app.post('/api/auth/register', rateLimit('register', 10, 60000), (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Valid email address required'),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid mobile number'),
    dateOfBirth: z.string().optional().default(''),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
    city: z.string().trim().min(2, 'City is required').max(80),
    state: z.string().trim().min(2, 'State is required').max(80),
    emergencyContactConsent: z.literal(true, {
      message: 'Emergency contact notification consent is required.',
    }),
    termsAccepted: z.literal(true, {
      message: 'Please accept the Terms and Privacy Policy.',
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }

  const db = readDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const now = new Date().toISOString();
  const userId = generateId('usr');
  const newUser: UserRecord = {
    id: userId,
    fullName: parsed.data.fullName,
    email: normalizedEmail,
    phone: parsed.data.phone,
    role: 'user',
    passwordHash: hashPassword(parsed.data.password),
    isActive: true,
    isSuspended: false,
    suspensionReason: null,
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(newUser);
  db.userProfiles.push({
    userId,
    dateOfBirth: parsed.data.dateOfBirth || '',
    city: parsed.data.city,
    state: parsed.data.state,
    address: '',
    bloodGroup: '',
    medicalNote: '',
    photoDataUrl: null,
    emergencyContactConsent: true,
    termsAccepted: true,
    updatedAt: now,
  });
  db.userPrivacySettings.push({
    userId,
    shareLiveLocationOnSos: true,
    allowGuardianHistoryAccess: false,
    locationUpdateIntervalSec: db.systemSettings.defaultLocationIntervalSec,
    sosCountdownSec: db.systemSettings.defaultCountdownSec,
    shakeDetectionEnabled: false,
    shakeThreshold: 22,
    voiceActivationEnabled: false,
    dataRetentionDays: 90,
    emailAlertsEnabled: true,
    inAppAlertsEnabled: true,
    updatedAt: now,
  });
  createInAppNotification(
    db,
    userId,
    'Welcome to SafeHer',
    'Add at least one trusted emergency contact and verify browser GPS permission before relying on SOS.',
    'system',
  );

  const token = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    token,
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    createdAt: now,
  });
  saveDb(db);
  setSessionCookie(res, token);
  res.status(201).json({
    token,
    user: toSafeUser(newUser),
    profile: db.userProfiles.find((p) => p.userId === userId),
    privacy: db.userPrivacySettings.find((p) => p.userId === userId),
  });
});

app.post('/api/auth/login', rateLimit('login', 20, 60000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().min(3, 'Email is required'),
    password: z.string().min(1, 'Password is required'),
    roleHint: z.enum(['user', 'admin']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }
  const db = readDb();
  const identifier = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === identifier);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.isSuspended) {
    return res.status(403).json({
      error: `Account suspended${user.suspensionReason ? `: ${user.suspensionReason}` : '.'}`,
    });
  }
  if (parsed.data.roleHint === 'admin' && user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access denied for this account.' });
  }

  const now = new Date().toISOString();
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions.push({
    token,
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    createdAt: now,
  });
  saveDb(db);
  setSessionCookie(res, token);
  res.json({
    token,
    user: toSafeUser(user),
    profile: db.userProfiles.find((p) => p.userId === user.id) || null,
    privacy: db.userPrivacySettings.find((p) => p.userId === user.id) || null,
  });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  const token = getBearerToken(req);
  if (token) {
    const db = readDb();
    db.sessions = db.sessions.filter((s) => s.token !== token);
    saveDb(db);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const user = req.user!;
  res.json({
    user: toSafeUser(user),
    profile: db.userProfiles.find((p) => p.userId === user.id) || null,
    privacy: db.userPrivacySettings.find((p) => p.userId === user.id) || null,
  });
});

app.post('/api/auth/forgot-password', rateLimit('forgot', 8, 60000), (req, res) => {
  const schema = z.object({ email: z.string().trim().email('Valid email address required') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  const db = readDb();
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (!user) {
    return res.json({
      message: 'If an account matches that email, a password reset instruction has been logged.',
      demoResetToken: null,
    });
  }
  const token = crypto.randomBytes(16).toString('hex');
  db.passwordResets.push({
    token,
    userId: user.id,
    expiresAt: new Date(Date.now() + 30 * 60000).toISOString(),
    used: false,
    createdAt: new Date().toISOString(),
  });
  saveDb(db);
  res.json({
    message:
      'Demo email mode: SMTP is not configured, so your temporary reset token is displayed below for verification.',
    demoResetToken: token,
  });
});

app.post('/api/auth/reset-password', rateLimit('reset', 8, 60000), (req, res) => {
  const schema = z.object({
    token: z.string().trim().min(6),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
  }
  const db = readDb();
  const record = db.passwordResets.find(
    (r) => r.token === parsed.data.token && !r.used && new Date(r.expiresAt).getTime() > Date.now(),
  );
  if (!record) {
    return res.status(400).json({ error: 'Invalid or expired reset token.' });
  }
  const user = db.users.find((u) => u.id === record.userId);
  if (!user) {
    return res.status(404).json({ error: 'User account not found.' });
  }
  user.passwordHash = hashPassword(parsed.data.newPassword);
  user.updatedAt = new Date().toISOString();
  record.used = true;
  db.sessions = db.sessions.filter((s) => s.userId !== user.id);
  saveDb(db);
  res.json({ message: 'Password updated successfully. Please log in with your new password.' });
});

// ==================== USER PROFILE & PRIVACY ====================

app.put('/api/user/profile', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid mobile number'),
    dateOfBirth: z.string().optional().default(''),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    address: z.string().max(240).optional().default(''),
    bloodGroup: z.string().max(12).optional().default(''),
    medicalNote: z.string().max(400).optional().default(''),
    photoDataUrl: z.string().max(3_000_000).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile fields.' });
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === req.user!.id)!;
  const now = new Date().toISOString();
  user.fullName = parsed.data.fullName;
  user.phone = parsed.data.phone;
  user.updatedAt = now;

  let profile = db.userProfiles.find((p) => p.userId === user.id);
  if (!profile) {
    profile = {
      userId: user.id,
      dateOfBirth: '',
      city: '',
      state: '',
      address: '',
      bloodGroup: '',
      medicalNote: '',
      photoDataUrl: null,
      emergencyContactConsent: true,
      termsAccepted: true,
      updatedAt: now,
    };
    db.userProfiles.push(profile);
  }
  if (parsed.data.photoDataUrl !== undefined) {
    if (
      parsed.data.photoDataUrl !== null &&
      !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(parsed.data.photoDataUrl)
    ) {
      return res.status(400).json({ error: 'Profile photo must be a PNG, JPEG, or WebP image.' });
    }
    profile.photoDataUrl = parsed.data.photoDataUrl;
  }
  profile.dateOfBirth = parsed.data.dateOfBirth;
  profile.city = parsed.data.city;
  profile.state = parsed.data.state;
  profile.address = parsed.data.address;
  profile.bloodGroup = parsed.data.bloodGroup;
  profile.medicalNote = parsed.data.medicalNote;
  profile.updatedAt = now;

  saveDb(db);
  res.json({ user: toSafeUser(user), profile });
});

app.put('/api/user/privacy', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    shareLiveLocationOnSos: z.boolean(),
    allowGuardianHistoryAccess: z.boolean(),
    locationUpdateIntervalSec: z.number().int().min(5).max(120),
    sosCountdownSec: z.number().int().min(0).max(15),
    shakeDetectionEnabled: z.boolean(),
    shakeThreshold: z.number().min(12).max(40),
    voiceActivationEnabled: z.boolean(),
    dataRetentionDays: z.number().int().min(7).max(365),
    emailAlertsEnabled: z.boolean(),
    inAppAlertsEnabled: z.boolean(),
    discreetTripleTapEnabled: z.boolean().optional(),
    discreetCancelPin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits').or(z.literal('')).optional(),
    escalationWindowSec: z.number().int().min(10).max(300).optional(),
    discordWebhookUrl: z.string().trim().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid privacy settings.' });
  }
  const db = readDb();
  let privacy = db.userPrivacySettings.find((p) => p.userId === req.user!.id);
  const now = new Date().toISOString();
  if (!privacy) {
    privacy = { userId: req.user!.id, ...parsed.data, updatedAt: now };
    db.userPrivacySettings.push(privacy);
  } else {
    Object.assign(privacy, parsed.data, { updatedAt: now });
  }
  saveDb(db);
  res.json({ privacy });
});

// ==================== DASHBOARD SUMMARY ====================

app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const uid = req.user!.id;
  const contacts = db.emergencyContacts.filter((c) => c.userId === uid);
  const incidents = db.emergencyIncidents
    .filter((i) => i.userId === uid)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const activeEmergency = incidents.find((i) => i.status === 'active') || null;
  const journeys = db.journeys
    .filter((j) => j.userId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activeJourneyRaw =
    journeys.find((j) => ['active', 'check_in_due', 'unconfirmed'].includes(j.status)) || null;
  const notifications = db.userNotifications
    .filter((n) => n.userId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({
    activeEmergency: activeEmergency ? hydrateIncident(db, activeEmergency, false, true) : null,
    contactCount: contacts.length,
    verifiedContactCount: contacts.filter((c) => c.verificationStatus === 'verified').length,
    totalEmergencies: incidents.length,
    activeJourney: activeJourneyRaw ? hydrateJourney(db, activeJourneyRaw) : null,
    unreadNotifications: notifications.filter((n) => !n.isRead).length,
    recentEmergencies: incidents.slice(0, 5).map((i) => hydrateIncident(db, i)),
    recentNotifications: notifications.slice(0, 5),
    myReportCount: db.safetyReports.filter((r) => r.userId === uid).length,
    maxContacts: db.systemSettings.maxContactsPerUser,
  });
});

// ==================== EMERGENCY CONTACTS ====================

app.get('/api/contacts', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const contacts = db.emergencyContacts
    .filter((c) => c.userId === req.user!.id)
    .sort((a, b) => a.priority - b.priority);
  res.json({ contacts, maxContacts: db.systemSettings.maxContactsPerUser });
});

app.post('/api/contacts', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2, 'Contact name is required').max(100),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid mobile number'),
    email: z.string().trim().email('Enter a valid email').or(z.literal('')).default(''),
    relationship: z.string().trim().min(2).max(60),
    priority: z.number().int().min(1).max(10).default(1),
    isPrimary: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact details.' });
  }
  const db = readDb();
  const uid = req.user!.id;
  const existing = db.emergencyContacts.filter((c) => c.userId === uid);
  if (existing.length >= db.systemSettings.maxContactsPerUser) {
    return res.status(400).json({
      error: `Maximum of ${db.systemSettings.maxContactsPerUser} emergency contacts allowed.`,
    });
  }
  const normalizedPhone = parsed.data.phone.replace(/[\s\-()]/g, '');
  if (existing.some((c) => c.phone.replace(/[\s\-()]/g, '') === normalizedPhone)) {
    return res.status(409).json({ error: 'This phone number is already in your emergency contacts.' });
  }
  const now = new Date().toISOString();
  if (parsed.data.isPrimary || existing.length === 0) {
    existing.forEach((c) => (c.isPrimary = false));
  }
  const contact = {
    id: generateId('cnt'),
    userId: uid,
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    relationship: parsed.data.relationship,
    priority: parsed.data.priority,
    isPrimary: parsed.data.isPrimary || existing.length === 0,
    verificationStatus: 'pending' as const,
    createdAt: now,
    updatedAt: now,
  };
  db.emergencyContacts.push(contact);
  createInAppNotification(
    db,
    uid,
    `Added emergency contact: ${contact.name}`,
    'Verify the contact or send a test alert to confirm your emergency list.',
    'contact',
    contact.id,
  );
  saveDb(db);
  res.status(201).json({ contact });
});

app.put('/api/contacts/:id', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid mobile number'),
    email: z.string().trim().email().or(z.literal('')).default(''),
    relationship: z.string().trim().min(2).max(60),
    priority: z.number().int().min(1).max(10),
    isPrimary: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact fields.' });
  }
  const db = readDb();
  const contact = db.emergencyContacts.find((c) => c.id === req.params.id && c.userId === req.user!.id);
  if (!contact) return res.status(404).json({ error: 'Emergency contact not found.' });

  const normalizedPhone = parsed.data.phone.replace(/[\s\-()]/g, '');
  const duplicate = db.emergencyContacts.some(
    (c) =>
      c.userId === req.user!.id &&
      c.id !== contact.id &&
      c.phone.replace(/[\s\-()]/g, '') === normalizedPhone,
  );
  if (duplicate) {
    return res.status(409).json({ error: 'Another contact already uses this mobile number.' });
  }

  if (parsed.data.isPrimary) {
    db.emergencyContacts
      .filter((c) => c.userId === req.user!.id)
      .forEach((c) => (c.isPrimary = false));
  }
  Object.assign(contact, parsed.data, { updatedAt: new Date().toISOString() });
  saveDb(db);
  res.json({ contact });
});

app.post('/api/contacts/:id/verify', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const contact = db.emergencyContacts.find((c) => c.id === req.params.id && c.userId === req.user!.id);
  if (!contact) return res.status(404).json({ error: 'Emergency contact not found.' });
  contact.verificationStatus = 'verified';
  contact.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({
    contact,
    message: 'Contact marked verified in demo verification mode.',
  });
});

function buildGuardianLink(req: Request, shareToken: string): string {
  const configured = process.env.APP_URL?.trim();
  const base =
    configured && !configured.startsWith('MY_')
      ? configured.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
  return `${base}/guardian/${encodeURIComponent(shareToken)}`;
}

app.post('/api/contacts/:id/test', requireAuth, async (req: AuthedRequest, res) => {
  const db = readDb();
  const contact = db.emergencyContacts.find((c) => c.id === req.params.id && c.userId === req.user!.id);
  if (!contact) return res.status(404).json({ error: 'Emergency contact not found.' });
  const now = new Date().toISOString();
  const smsResult = contact.email
    ? null
    : await sendSms(
        contact.phone,
        `SafeHer test alert from ${req.user!.fullName}: you are saved as a trusted emergency contact.`,
      );
  const logEntry: NotificationLog = {
    id: generateId('nlog'),
    userId: req.user!.id,
    emergencyId: null,
    journeyId: null,
    recipientName: contact.name,
    recipientTarget: contact.email || contact.phone,
    channel: contact.email ? 'email' : 'sms',
    messageType: 'test_notification',
    status: contact.email ? 'logged_demo' : smsResult!.status,
    providerResponse: contact.email
      ? 'Demo email backend logged test alert (no external SMTP configured).'
      : smsResult!.providerResponse,
    retryCount: 0,
    createdAt: now,
  };
  db.notificationLogs.unshift(logEntry);
  saveDb(db);
  res.json({
    log: logEntry,
    message: contact.email
      ? `Test notification logged for ${contact.name} (demo email mode — not sent over external SMTP).`
      : smsResult!.status === 'sent'
        ? `Test SMS sent to ${contact.name} (${contact.phone}).`
        : smsResult!.providerResponse,
  });
});

app.delete('/api/contacts/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const idx = db.emergencyContacts.findIndex((c) => c.id === req.params.id && c.userId === req.user!.id);
  if (idx === -1) return res.status(404).json({ error: 'Emergency contact not found.' });
  db.emergencyContacts.splice(idx, 1);
  db.journeyContacts = db.journeyContacts.filter((jc) => jc.contactId !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

// ==================== SOS EMERGENCY MODULE ====================

app.get('/api/sos', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const incidents = db.emergencyIncidents
    .filter((i) => i.userId === req.user!.id)
    .filter((i) => (!statusFilter || statusFilter === 'all' ? true : i.status === statusFilter))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((i) => hydrateIncident(db, i, false, true));
  res.json({ incidents });
});

app.get('/api/sos/active', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const active = db.emergencyIncidents.find((i) => i.userId === req.user!.id && i.status === 'active');
  res.json({
    active: active ? hydrateIncident(db, active, false, true) : null,
    smsConfigured: isSmsGatewayConfigured(),
  });
});

app.post('/api/sos/activate', requireAuth, rateLimit('sos', 8, 60000), async (req: AuthedRequest, res) => {
  const schema = z.object({
    emergencyType: z.string().trim().min(2).max(80).default('Emergency SOS Alert'),
    activationMethod: z.enum(['manual', 'shake', 'voice', 'secret_gesture', 'journey_escalation']).default('manual'),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid SOS payload.' });
  }

  const db = readDb();
  const user = db.users.find((u) => u.id === req.user!.id)!;
  const existingActive = db.emergencyIncidents.find((i) => i.userId === user.id && i.status === 'active');
  if (existingActive) {
    return res.status(409).json({
      error: `An active emergency (${existingActive.incidentCode}) is already open.`,
      incident: hydrateIncident(db, existingActive, false, true),
    });
  }

  const now = new Date().toISOString();
  const lat = parsed.data.latitude ?? null;
  const lng = parsed.data.longitude ?? null;
  const accuracy = parsed.data.accuracy ?? null;
  const mapUrl =
    lat !== null && lng !== null
      ? `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=16/${lat.toFixed(6)}/${lng.toFixed(6)}`
      : null;

  const incidentCode = generateIncidentCode();
  const incidentId = generateId('inc');
  const shareToken = generateShareToken();
  const messageText = buildSosMessage({
    userName: user.fullName,
    latitude: lat,
    longitude: lng,
    mapUrl,
    incidentCode,
    timestamp: now,
  });

  // Sort contacts by priority and notify EVERY registered emergency contact immediately on SOS
  const contacts = db.emergencyContacts
    .filter((c) => c.userId === user.id)
    .sort((a, b) => (a.isPrimary ? -1 : b.isPrimary ? 1 : a.priority - b.priority));
  const tier1Contacts = contacts;

  const incident: EmergencyIncident = {
    id: incidentId,
    incidentCode,
    userId: user.id,
    emergencyType: parsed.data.emergencyType,
    activationMethod: parsed.data.activationMethod,
    status: 'active',
    adminReviewStatus: 'unreviewed',
    adminNotes: '',
    latitude: lat,
    longitude: lng,
    accuracy,
    mapUrl,
    shareToken,
    messageText,
    escalationTier: 1,
    escalationHistory: [
      {
        tier: 1,
        label: 'Tier 1 — All Emergency Contacts',
        recipients: tier1Contacts.map((c) => c.name),
        triggeredAt: now,
      },
    ],
    startedAt: now,
    endedAt: null,
    updatedAt: now,
  };
  db.emergencyIncidents.unshift(incident);

  if (lat !== null && lng !== null) {
    db.locationLogs.push({
      id: generateId('loc'),
      userId: user.id,
      emergencyId: incidentId,
      journeyId: null,
      latitude: lat,
      longitude: lng,
      accuracy,
      trackingStatus: 'active',
      createdAt: now,
    });
  }

  const guardianLink = buildGuardianLink(req, shareToken);
  const smsBody = `${messageText}\n\nGuardian link: ${guardianLink}`;
  const smsResults = await Promise.all(
    tier1Contacts.map(async (contact) => ({
      contact,
      result: await sendSms(contact.phone, smsBody),
    })),
  );

  for (const { contact, result } of smsResults) {
    if (contact.email) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: user.id,
        emergencyId: incidentId,
        journeyId: null,
        recipientName: contact.name,
        recipientTarget: contact.email,
        channel: 'email',
        messageType: 'sos_escalation_tier_1',
        status: 'logged_demo',
        providerResponse: 'Tier 1 primary alert recorded in local demo email log (SMTP unconfigured).',
        retryCount: 0,
        createdAt: now,
      });
    }
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: user.id,
      emergencyId: incidentId,
      journeyId: null,
      recipientName: contact.name,
      recipientTarget: contact.phone,
      channel: 'sms',
      messageType: 'sos_escalation_tier_1',
      status: result.status,
      providerResponse: result.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }

  if (isTelegramConfigured()) {
    const tgResult = await sendTelegramAlert(smsBody);
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: user.id,
      emergencyId: incidentId,
      journeyId: null,
      recipientName: 'Telegram Emergency Alert',
      recipientTarget: process.env.TELEGRAM_CHAT_ID || 'telegram',
      channel: 'in_app',
      messageType: 'sos_escalation_tier_1',
      status: tgResult.status,
      providerResponse: tgResult.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }

  if (isWhatsAppGatewayConfigured()) {
    const waResults = await Promise.all(
      tier1Contacts.map(async (contact) => ({
        contact,
        result: await sendWhatsApp(contact.phone, smsBody),
      })),
    );
    for (const { contact, result } of waResults) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: user.id,
        emergencyId: incidentId,
        journeyId: null,
        recipientName: `${contact.name} (WhatsApp)`,
        recipientTarget: contact.phone,
        channel: 'sms',
        messageType: 'sos_escalation_tier_1',
        status: result.status,
        providerResponse: result.providerResponse,
        retryCount: 0,
        createdAt: now,
      });
    }
  }

  const userPrivacy = db.userPrivacySettings.find((p) => p.userId === user.id);
  const userDiscordWebhook = userPrivacy?.discordWebhookUrl?.trim() || undefined;
  if (isDiscordConfigured(userDiscordWebhook)) {
    const dcResult = await sendDiscordAlert(smsBody, userDiscordWebhook);
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: user.id,
      emergencyId: incidentId,
      journeyId: null,
      recipientName: userDiscordWebhook ? 'Personal Discord Alert' : 'Discord Emergency Alert',
      recipientTarget: 'discord-webhook',
      channel: 'in_app',
      messageType: 'sos_escalation_tier_1',
      status: dcResult.status,
      providerResponse: dcResult.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }

  createInAppNotification(
    db,
    user.id,
    `SOS Activated: ${incidentCode}`,
    tier1Contacts.length > 0
      ? `Emergency alert triggered for ${tier1Contacts.length} contact(s): ${tier1Contacts.map((c) => c.name).join(', ')}.`
      : 'Incident created. No emergency contacts were configured—please call 112 directly if you need help.',
    'sos',
    incidentId,
  );
  saveDb(db);
  res.status(201).json({ incident: hydrateIncident(db, incident, false, true) });
});

app.post('/api/sos/:id/escalate', requireAuth, async (req: AuthedRequest, res) => {
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
  if (!incident) return res.status(404).json({ error: 'Emergency incident not found.' });
  if (incident.status !== 'active') {
    return res.status(400).json({ error: 'Cannot escalate an ended emergency.' });
  }
  const contacts = db.emergencyContacts
    .filter((c) => c.userId === req.user!.id)
    .sort((a, b) => (a.isPrimary ? -1 : b.isPrimary ? 1 : a.priority - b.priority));

  const currentTier = incident.escalationTier || 1;
  const nextTier = Math.min(currentTier + 1, 3);
  const now = new Date().toISOString();

  const targets =
    nextTier === 2
      ? contacts.slice(1, 2)
      : contacts.slice(1);
  const recipientList = targets.length > 0 ? targets : contacts;
  const label =
    nextTier === 2
      ? 'Tier 2 — Secondary Contact Escalation'
      : 'Tier 3 — All Trusted Contacts & 112 Reminder';

  incident.escalationTier = nextTier;
  incident.updatedAt = now;
  incident.escalationHistory = [
    ...(incident.escalationHistory || []),
    {
      tier: nextTier,
      label,
      recipients: recipientList.map((c) => c.name),
      triggeredAt: now,
    },
  ];

  const guardianLink = buildGuardianLink(req, incident.shareToken);
  const smsBody = `${incident.messageText}\n\nGuardian link: ${guardianLink}`;
  const smsResults = await Promise.all(
    recipientList.map(async (contact) => ({
      contact,
      result: await sendSms(contact.phone, smsBody),
    })),
  );

  for (const { contact, result } of smsResults) {
    if (contact.email) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: req.user!.id,
        emergencyId: incident.id,
        journeyId: null,
        recipientName: contact.name,
        recipientTarget: contact.email,
        channel: 'email',
        messageType: `sos_escalation_tier_${nextTier}`,
        status: 'logged_demo',
        providerResponse: `Escalation Tier ${nextTier} logged in demo email mode.`,
        retryCount: 0,
        createdAt: now,
      });
    }
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: req.user!.id,
      emergencyId: incident.id,
      journeyId: null,
      recipientName: contact.name,
      recipientTarget: contact.phone,
      channel: 'sms',
      messageType: `sos_escalation_tier_${nextTier}`,
      status: result.status,
      providerResponse: result.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }
  createInAppNotification(
    db,
    req.user!.id,
    `SOS Escalated to Tier ${nextTier}: ${incident.incidentCode}`,
    recipientList.length > 0
      ? `Escalated alert logged for: ${recipientList.map((c) => c.name).join(', ')}.`
      : 'No additional contacts configured—please call official helpline 112.',
    'sos',
    incident.id,
  );
  saveDb(db);
  res.json({ incident: hydrateIncident(db, incident, false, true) });
});

app.post('/api/sos/:id/location', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid GPS coordinates are required.' });
  }
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
  if (!incident) return res.status(404).json({ error: 'Emergency incident not found.' });
  if (incident.status !== 'active') {
    return res.status(400).json({ error: 'Cannot update location for an ended emergency.' });
  }
  const now = new Date().toISOString();
  incident.latitude = parsed.data.latitude;
  incident.longitude = parsed.data.longitude;
  incident.accuracy = parsed.data.accuracy ?? null;
  incident.mapUrl = `https://www.openstreetmap.org/?mlat=${parsed.data.latitude.toFixed(6)}&mlon=${parsed.data.longitude.toFixed(6)}#map=16/${parsed.data.latitude.toFixed(6)}/${parsed.data.longitude.toFixed(6)}`;
  incident.updatedAt = now;
  const user = db.users.find((u) => u.id === req.user!.id)!;
  incident.messageText = buildSosMessage({
    userName: user.fullName,
    latitude: incident.latitude,
    longitude: incident.longitude,
    mapUrl: incident.mapUrl,
    incidentCode: incident.incidentCode,
    timestamp: incident.startedAt,
  });

  const loc = {
    id: generateId('loc'),
    userId: req.user!.id,
    emergencyId: incident.id,
    journeyId: null,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    accuracy: parsed.data.accuracy ?? null,
    trackingStatus: 'active' as const,
    createdAt: now,
  };
  db.locationLogs.push(loc);
  saveDb(db);
  res.json({ incident: hydrateIncident(db, incident, false, true), location: loc });
});

app.post('/api/sos/:id/notifications/:logId/retry', requireAuth, async (req: AuthedRequest, res) => {
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
  if (!incident) return res.status(404).json({ error: 'Emergency incident not found.' });
  const log = db.notificationLogs.find((n) => n.id === req.params.logId && n.emergencyId === incident.id);
  if (!log) return res.status(404).json({ error: 'Notification log entry not found.' });
  if (log.channel !== 'sms') {
    return res.status(400).json({ error: 'Only SMS notifications can be retried automatically.' });
  }
  if (log.status === 'sent' || log.status === 'delivered' || log.status === 'confirmed') {
    return res.status(400).json({ error: 'This notification was already sent. Duplicate retry blocked.' });
  }
  if (!isSmsGatewayConfigured()) {
    log.status = 'not_configured';
    log.providerResponse =
      'SMS Provider Not Configured (set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in .env).';
    saveDb(db);
    return res.status(400).json({
      error: 'SMS Provider Not Configured',
      smsConfigured: false,
      incident: hydrateIncident(db, incident, false, true),
    });
  }
  const MAX_RETRIES = 3;
  if ((log.retryCount || 0) >= MAX_RETRIES) {
    return res.status(400).json({
      error: `Maximum retry limit (${MAX_RETRIES}) reached for this notification. Use the Call or SMS App fallback.`,
      smsConfigured: true,
    });
  }
  const guardianLink = buildGuardianLink(req, incident.shareToken);
  const smsBody = `${incident.messageText}\n\nGuardian link: ${guardianLink}`;
  const result = await sendSms(log.recipientTarget, smsBody);
  log.status = result.status;
  log.providerResponse = result.providerResponse;
  log.providerMessageSid = result.sid ?? null;
  log.retryCount = (log.retryCount || 0) + 1;
  log.createdAt = new Date().toISOString();
  saveDb(db);
  res.json({ log, incident: hydrateIncident(db, incident, false, true), smsConfigured: result.configured });
});

app.post('/api/sos/:id/resolve', requireAuth, async (req: AuthedRequest, res) => {
  const resolution = req.body?.status === 'cancelled' ? 'cancelled' : 'resolved';
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.id === req.params.id && i.userId === req.user!.id);
  if (!incident) return res.status(404).json({ error: 'Emergency incident not found.' });
  const now = new Date().toISOString();
  incident.status = resolution;
  incident.endedAt = now;
  incident.updatedAt = now;

  db.locationLogs
    .filter((l) => l.emergencyId === incident.id)
    .forEach((l) => (l.trackingStatus = 'stopped'));

  const user = db.users.find((u) => u.id === req.user!.id);
  const contacts = db.emergencyContacts.filter((c) => c.userId === req.user!.id);
  const smsBody =
    resolution === 'cancelled'
      ? `SafeHer update: ${user?.fullName || 'Your contact'} cancelled alert ${incident.incidentCode} as accidental.`
      : `SafeHer update: ${user?.fullName || 'Your contact'} has marked herself SAFE. Emergency ${incident.incidentCode} is now resolved.`;

  const smsConfigured = isSmsGatewayConfigured();
  const smsResults = smsConfigured
    ? await Promise.all(
        contacts.map(async (contact) => ({
          contact,
          result: await sendSms(contact.phone, smsBody),
        })),
      )
    : contacts.map((contact) => ({
        contact,
        result: {
          configured: false,
          status: 'failed' as const,
          providerResponse:
            'Automatic SMS is not configured. Resolution was saved in the app log only.',
        },
      }));

  for (const { contact, result } of smsResults) {
    if (contact.email) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: req.user!.id,
        emergencyId: incident.id,
        journeyId: null,
        recipientName: contact.name,
        recipientTarget: contact.email,
        channel: 'email',
        messageType: resolution === 'cancelled' ? 'sos_cancelled' : 'sos_resolved',
        status: 'logged_demo',
        providerResponse:
          resolution === 'cancelled'
            ? 'All-clear cancellation notice recorded in local demo email log.'
            : 'User marked herself safe. Resolution notice recorded in local demo email log.',
        retryCount: 0,
        createdAt: now,
      });
    }
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: req.user!.id,
      emergencyId: incident.id,
      journeyId: null,
      recipientName: contact.name,
      recipientTarget: contact.phone,
      channel: 'sms',
      messageType: resolution === 'cancelled' ? 'sos_cancelled' : 'sos_resolved',
      status: result.status,
      providerResponse: result.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }
  if (isTelegramConfigured()) {
    const tgResult = await sendTelegramAlert(smsBody);
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: req.user!.id,
      emergencyId: incident.id,
      journeyId: null,
      recipientName: 'Telegram Emergency Alert',
      recipientTarget: process.env.TELEGRAM_CHAT_ID || 'telegram',
      channel: 'in_app',
      messageType: resolution === 'cancelled' ? 'sos_cancelled' : 'sos_resolved',
      status: tgResult.status,
      providerResponse: tgResult.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }
  if (isWhatsAppGatewayConfigured()) {
    const waResults = await Promise.all(
      contacts.map(async (contact) => ({
        contact,
        result: await sendWhatsApp(contact.phone, smsBody),
      })),
    );
    for (const { contact, result } of waResults) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: req.user!.id,
        emergencyId: incident.id,
        journeyId: null,
        recipientName: `${contact.name} (WhatsApp)`,
        recipientTarget: contact.phone,
        channel: 'sms',
        messageType: resolution === 'cancelled' ? 'sos_cancelled' : 'sos_resolved',
        status: result.status,
        providerResponse: result.providerResponse,
        retryCount: 0,
        createdAt: now,
      });
    }
  }

  const resolvePrivacy = db.userPrivacySettings.find((p) => p.userId === req.user!.id);
  const resolveDiscordWebhook = resolvePrivacy?.discordWebhookUrl?.trim() || undefined;
  if (isDiscordConfigured(resolveDiscordWebhook)) {
    const dcResult = await sendDiscordAlert(smsBody, resolveDiscordWebhook);
    db.notificationLogs.unshift({
      id: generateId('nlog'),
      userId: req.user!.id,
      emergencyId: incident.id,
      journeyId: null,
      recipientName: resolveDiscordWebhook ? 'Personal Discord Alert' : 'Discord Emergency Alert',
      recipientTarget: 'discord-webhook',
      channel: 'in_app',
      messageType: resolution === 'cancelled' ? 'sos_cancelled' : 'sos_resolved',
      status: dcResult.status,
      providerResponse: dcResult.providerResponse,
      retryCount: 0,
      createdAt: now,
    });
  }
  createInAppNotification(
    db,
    req.user!.id,
    `Emergency ${incident.incidentCode} ${resolution === 'cancelled' ? 'cancelled' : 'resolved'}`,
    'Location tracking has stopped and your status update was logged for emergency contacts.',
    'sos',
    incident.id,
  );
  saveDb(db);
  res.json({ incident: hydrateIncident(db, incident, false, true), smsConfigured });
});

// ==================== GUARDIAN SECURE LINK (SCOPED ACCESS) ====================

app.get('/api/guardian/:token', (req, res) => {
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.shareToken === req.params.token);
  if (!incident) {
    return res.status(404).json({ error: 'Emergency link not found or expired.' });
  }
  // Expiring access token: resolved/cancelled links expire 24 hours after ending
  if (incident.status !== 'active' && incident.endedAt) {
    const expiredAt = new Date(incident.endedAt).getTime() + 24 * 60 * 60 * 1000;
    if (Date.now() > expiredAt) {
      return res.status(410).json({ error: 'This guardian emergency link has expired.' });
    }
  }
  const owner = db.users.find((u) => u.id === incident.userId);
  const acknowledgements = db.contactAcknowledgements.filter((a) => a.emergencyId === incident.id);
  const locations =
    incident.status === 'active'
      ? db.locationLogs.filter((l) => l.emergencyId === incident.id).slice(-20)
      : [];
  // Strictly scoped: NO user email, address, medical notes, or full location history
  res.json({
    emergency: {
      incidentCode: incident.incidentCode,
      userName: owner?.fullName || 'SafeHer User',
      userPhone: owner?.phone || '',
      emergencyType: incident.emergencyType,
      status: incident.status,
      latitude: incident.latitude,
      longitude: incident.longitude,
      accuracy: incident.accuracy,
      mapUrl: incident.mapUrl,
      startedAt: incident.startedAt,
      endedAt: incident.endedAt,
      updatedAt: incident.updatedAt,
      locations,
      acknowledgements,
    },
  });
});

app.post('/api/guardian/:token/acknowledge', rateLimit('ack', 10, 60000), (req, res) => {
  const schema = z.object({
    contactName: z.string().trim().min(2).max(100),
    note: z.string().trim().max(300).default('Alert acknowledged. Checking in now.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter your name to acknowledge.' });
  }
  const db = readDb();
  const incident = db.emergencyIncidents.find((i) => i.shareToken === req.params.token);
  if (!incident) return res.status(404).json({ error: 'Emergency link not found.' });

  const now = new Date().toISOString();
  const ack = {
    id: generateId('ack'),
    emergencyId: incident.id,
    contactId: null,
    contactName: parsed.data.contactName,
    note: parsed.data.note,
    acknowledgedAt: now,
  };
  db.contactAcknowledgements.unshift(ack);
  db.notificationLogs.unshift({
    id: generateId('nlog'),
    userId: incident.userId,
    emergencyId: incident.id,
    journeyId: null,
    recipientName: parsed.data.contactName,
    recipientTarget: 'guardian_link',
    channel: 'in_app',
    messageType: 'contact_acknowledgement',
    status: 'confirmed',
    providerResponse: 'Guardian confirmed alert via secure link.',
    retryCount: 0,
    createdAt: now,
  });
  createInAppNotification(
    db,
    incident.userId,
    `${parsed.data.contactName} acknowledged your alert`,
    parsed.data.note,
    'sos',
    incident.id,
  );
  saveDb(db);
  res.status(201).json({ acknowledgement: ack });
});

// ==================== STANDALONE LOCATION LOGS ====================

app.post('/api/tracking/log', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
    journeyId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid coordinates.' });
  }
  const db = readDb();
  const loc = {
    id: generateId('loc'),
    userId: req.user!.id,
    emergencyId: null,
    journeyId: parsed.data.journeyId ?? null,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    accuracy: parsed.data.accuracy ?? null,
    trackingStatus: 'active' as const,
    createdAt: new Date().toISOString(),
  };
  db.locationLogs.push(loc);
  saveDb(db);
  res.status(201).json({ location: loc });
});

// ==================== JOURNEY MONITORING ====================

app.get('/api/journeys', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const journeys = db.journeys
    .filter((j) => j.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((j) => hydrateJourney(db, j));
  res.json({ journeys });
});

app.post('/api/journeys', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    origin: z.string().trim().min(2).max(140),
    destination: z.string().trim().min(2).max(140),
    journeyDate: z.string().trim().min(8).max(20),
    expectedDeparture: z.string().trim().min(4).max(10),
    expectedArrival: z.string().trim().min(4).max(10),
    gracePeriodMin: z.number().int().min(5).max(120).default(15),
    description: z.string().max(400).default(''),
    contactIds: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid journey details.' });
  }
  const db = readDb();
  const now = new Date().toISOString();
  const journeyId = generateId('jrn');
  const raw = {
    id: journeyId,
    userId: req.user!.id,
    origin: parsed.data.origin,
    destination: parsed.data.destination,
    journeyDate: parsed.data.journeyDate,
    expectedDeparture: parsed.data.expectedDeparture,
    expectedArrival: parsed.data.expectedArrival,
    gracePeriodMin: parsed.data.gracePeriodMin,
    description: parsed.data.description,
    status: 'planned' as const,
    startedAt: null,
    checkedInAt: null,
    escalatedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.journeys.unshift(raw);
  const ownedContactIds = new Set(
    db.emergencyContacts.filter((c) => c.userId === req.user!.id).map((c) => c.id),
  );
  for (const cid of parsed.data.contactIds) {
    if (ownedContactIds.has(cid)) {
      db.journeyContacts.push({ id: generateId('jc'), journeyId, contactId: cid });
    }
  }
  saveDb(db);
  res.status(201).json({ journey: hydrateJourney(db, raw) });
});

app.post('/api/journeys/:id/status', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['active', 'check_in_due', 'unconfirmed', 'completed', 'cancelled']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid journey status.' });
  const db = readDb();
  const journey = db.journeys.find((j) => j.id === req.params.id && j.userId === req.user!.id);
  if (!journey) return res.status(404).json({ error: 'Journey not found.' });
  const now = new Date().toISOString();
  journey.status = parsed.data.status;
  journey.updatedAt = now;
  if (parsed.data.status === 'active' && !journey.startedAt) journey.startedAt = now;
  if (parsed.data.status === 'completed') journey.checkedInAt = now;
  if (parsed.data.status === 'unconfirmed') {
    journey.escalatedAt = now;
    const jContacts = db.journeyContacts
      .filter((jc) => jc.journeyId === journey.id)
      .map((jc) => db.emergencyContacts.find((c) => c.id === jc.contactId))
      .filter(Boolean);
    for (const c of jContacts) {
      db.notificationLogs.unshift({
        id: generateId('nlog'),
        userId: req.user!.id,
        emergencyId: null,
        journeyId: journey.id,
        recipientName: c!.name,
        recipientTarget: c!.email || c!.phone,
        channel: c!.email ? 'email' : 'in_app',
        messageType: 'missed_journey_checkin',
        status: c!.email ? 'logged_demo' : 'sent',
        providerResponse: 'Unconfirmed journey alert logged (does not assume emergency).',
        retryCount: 0,
        createdAt: now,
      });
    }
    createInAppNotification(
      db,
      req.user!.id,
      'Journey Check-In Unconfirmed',
      `Your journey to ${journey.destination} passed its check-in window. Please confirm you reached safely or activate SOS if you need help.`,
      'journey',
      journey.id,
    );
  } else if (parsed.data.status === 'completed') {
    createInAppNotification(
      db,
      req.user!.id,
      'Journey Completed Safely',
      `Confirmed safe arrival at ${journey.destination}.`,
      'journey',
      journey.id,
    );
  }
  saveDb(db);
  res.json({ journey: hydrateJourney(db, journey) });
});

app.post('/api/journeys/:id/ping', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid check-in payload.' });
  const db = readDb();
  const journey = db.journeys.find((j) => j.id === req.params.id && j.userId === req.user!.id);
  if (!journey) return res.status(404).json({ error: 'Journey not found.' });
  const now = new Date().toISOString();
  journey.lastCheckInPingAt = now;
  if (journey.status === 'check_in_due' || journey.status === 'unconfirmed') {
    journey.status = 'active';
  }
  journey.updatedAt = now;
  if (parsed.data.latitude != null && parsed.data.longitude != null) {
    db.locationLogs.push({
      id: generateId('loc'),
      userId: req.user!.id,
      emergencyId: null,
      journeyId: journey.id,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accuracy: parsed.data.accuracy ?? null,
      trackingStatus: 'active',
      createdAt: now,
    });
  }
  saveDb(db);
  res.json({ journey: hydrateJourney(db, journey) });
});

// ==================== UNSAFE AREA REPORTING ====================

const REPORT_CATEGORIES: ReportCategory[] = [
  'Harassment',
  'Stalking',
  'Poor lighting',
  'Suspicious activity',
  'Unsafe public transport area',
  'Isolated location',
  'Other safety concern',
];

app.get('/api/reports/mine', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const reports = db.safetyReports
    .filter((r) => r.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ evidenceBase64, ...rest }) => ({ ...rest, hasEvidence: Boolean(evidenceBase64) }));
  res.json({ reports });
});

app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    category: z.enum(REPORT_CATEGORIES as [ReportCategory, ...ReportCategory[]]),
    areaName: z.string().trim().min(3).max(160),
    city: z.string().trim().min(2).max(80),
    description: z.string().trim().min(12).max(1500),
    incidentDate: z.string().trim().min(8).max(20),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    evidenceFileName: z.string().max(180).nullable().optional(),
    evidenceMime: z.string().max(100).nullable().optional(),
    evidenceBase64: z.string().max(4_000_000).nullable().optional(),
    consentConfirmed: z.literal(true, {
      message: 'Please confirm privacy-conscious moderation consent.',
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report data.' });
  }
  if (parsed.data.evidenceBase64 && parsed.data.evidenceMime) {
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(parsed.data.evidenceMime)) {
      return res.status(400).json({ error: 'Supporting evidence must be PNG, JPEG, WebP, or PDF.' });
    }
  }
  const db = readDb();
  const lat = parsed.data.latitude ?? null;
  const lng = parsed.data.longitude ?? null;
  const duplicateOfId = checkDuplicateReport(
    db,
    parsed.data.category,
    parsed.data.city,
    parsed.data.areaName,
    lat,
    lng,
  );
  const now = new Date().toISOString();
  const report = {
    id: generateId('rep'),
    userId: req.user!.id,
    category: parsed.data.category,
    areaName: parsed.data.areaName,
    city: parsed.data.city,
    description: parsed.data.description,
    incidentDate: parsed.data.incidentDate,
    latitude: lat,
    longitude: lng,
    approximateLat: approximateCoord(lat),
    approximateLng: approximateCoord(lng),
    evidenceFileName: parsed.data.evidenceFileName || null,
    evidenceMime: parsed.data.evidenceMime || null,
    evidenceBase64: parsed.data.evidenceBase64 || null,
    consentConfirmed: true,
    status: 'submitted' as ReportStatus,
    moderatorNotes: duplicateOfId ? `Potential duplicate of report ${duplicateOfId}.` : '',
    duplicateOfId,
    createdAt: now,
    updatedAt: now,
  };
  db.safetyReports.unshift(report);
  createInAppNotification(
    db,
    req.user!.id,
    'Safety report submitted',
    `Your report for ${report.areaName} is awaiting administrator review before appearing on the public map.`,
    'report',
    report.id,
  );
  saveDb(db);
  const { evidenceBase64: _hidden, ...publicPart } = report;
  res.status(201).json({
    report: { ...publicPart, hasEvidence: Boolean(_hidden) },
    duplicateWarning: Boolean(duplicateOfId),
  });
});

app.delete('/api/reports/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const idx = db.safetyReports.findIndex((r) => r.id === req.params.id && r.userId === req.user!.id);
  if (idx === -1) return res.status(404).json({ error: 'Report not found.' });
  const r = db.safetyReports[idx];
  if (r.status === 'verified' || r.status === 'resolved') {
    return res.status(400).json({ error: 'Verified or resolved reports cannot be deleted by the submitter.' });
  }
  db.safetyReports.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

// ==================== AI SAFETY ASSISTANT ====================

app.post('/api/assistant/chat', requireAuth, rateLimit('assistant', 25, 60000), async (req: AuthedRequest, res) => {
  const schema = z.object({
    message: z.string().trim().min(2).max(1000),
    language: z.enum(['en', 'kn', 'hi']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a safety question.' });
  }
  try {
    const reply = await runSafetyAssistant(parsed.data.message, parsed.data.language);
    res.json({ reply });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AI Safety Assistant right now.';
    res.status(502).json({ error: msg });
  }
});

// ==================== NEARBY EMERGENCY SERVICES ====================

app.get('/api/nearby/services', requireAuth, rateLimit('nearby', 30, 60000), async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius = req.query.radius !== undefined ? Number(req.query.radius) : 6000;
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
  }
  const safeRadius = Number.isFinite(radius) ? Math.max(1000, Math.min(15000, Math.round(radius))) : 6000;
  try {
    const result = await fetchNearbyEmergencyServices(lat, lng, safeRadius);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch nearby emergency services.';
    res.status(502).json({
      error: 'Nearby emergency services data provider (OpenStreetMap Overpass) is temporarily unavailable. Please retry or dial 112 in an emergency.',
      detail: msg,
      errorCode: 'overpass_unavailable',
    });
  }
});

app.get('/api/nearby/geocode', requireAuth, rateLimit('geocode', 25, 60000), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 160) {
    return res.status(400).json({ error: 'Enter a city, area, or landmark name (at least 2 characters).' });
  }
  try {
    const result = await geocodeLocation(q);
    if (!result) {
      return res.status(404).json({ error: 'Location not found. Try adding your city or state name.' });
    }
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Geocoding service unavailable.';
    res.status(502).json({ error: `Unable to search location right now: ${msg}` });
  }
});

app.get('/api/nearby/reverse', requireAuth, rateLimit('reverse_geo', 30, 60000), async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'Valid coordinates are required.' });
  }
  const label = await reverseGeocodeLocation(lat, lng);
  res.json({ label });
});

// ==================== AI-ASSISTED SAFE ROUTE RECOMMENDATION ====================

function pointToSegmentKm(
  lat: number,
  lng: number,
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const x = (lng - lng1) * Math.cos(((lat1 + lat) / 2) * (Math.PI / 180));
  const y = lat - lat1;
  const dx = (lng2 - lng1) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  const dy = lat2 - lat1;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) t = Math.max(0, Math.min(1, (x * dx + y * dy) / lenSq));
  const projX = t * dx;
  const projY = t * dy;
  const distDeg = Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
  return distDeg * (Math.PI / 180) * R;
}

function minDistToRouteKm(lat: number, lng: number, coords: Array<[number, number]>): number {
  let min = Infinity;
  const step = Math.max(1, Math.floor(coords.length / 60));
  for (let i = 0; i < coords.length - step; i += step) {
    const a = coords[i];
    const b = coords[Math.min(i + step, coords.length - 1)];
    const d = pointToSegmentKm(lat, lng, a[0], a[1], b[0], b[1]);
    if (d < min) min = d;
  }
  return min;
}

app.post('/api/safe-routes/evaluate', requireAuth, rateLimit('routes', 15, 60000), async (req: AuthedRequest, res) => {
  const schema = z.object({
    sourceText: z.string().trim().min(2).max(160),
    destinationText: z.string().trim().min(2).max(160),
    sourceLat: z.number().min(-90).max(90).optional(),
    sourceLng: z.number().min(-180).max(180).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter valid source and destination locations.' });
  }

  async function geocodePlace(query: string): Promise<{ lat: number; lng: number; display: string } | null> {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'SafeHer-BCA-SafetyApp/1.0' } });
    if (!r.ok) return null;
    const data = (await r.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!data[0]) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon), display: data[0].display_name };
  }

  try {
    let origin =
      parsed.data.sourceLat !== undefined && parsed.data.sourceLng !== undefined
        ? { lat: parsed.data.sourceLat, lng: parsed.data.sourceLng, display: parsed.data.sourceText }
        : await geocodePlace(parsed.data.sourceText);
    const dest = await geocodePlace(parsed.data.destinationText);

    if (!origin || !dest) {
      return res.status(404).json({
        error: 'Could not geocode source or destination via OpenStreetMap. Try including city name (e.g., "Indiranagar, Bengaluru").',
      });
    }

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?alternatives=true&overview=full&geometries=geojson`;
    const routeRes = await fetch(osrmUrl);
    if (!routeRes.ok) {
      return res.status(502).json({ error: 'Routing service is temporarily unavailable.' });
    }
    const routeData = (await routeRes.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: Array<[number, number]> };
      }>;
    };

    const rawRoutes = routeData.routes || [];
    if (rawRoutes.length === 0) {
      return res.status(404).json({ error: 'No drivable/mapped routes found between these points.' });
    }

    // Query nearby police & hospitals around route midpoint (best effort)
    const midLat = (origin.lat + dest.lat) / 2;
    const midLng = (origin.lng + dest.lng) / 2;
    let facilities: Array<{ lat: number; lng: number; type: string }> = [];
    try {
      const ovQuery = `[out:json][timeout:6];(node["amenity"="police"](around:6000,${midLat},${midLng});node["amenity"="hospital"](around:6000,${midLat},${midLng}););out body 40;`;
      const ovRes = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(ovQuery)}`);
      if (ovRes.ok) {
        const ovData = (await ovRes.json()) as {
          elements?: Array<{ lat: number; lon: number; tags?: Record<string, string> }>;
        };
        facilities = (ovData.elements || []).map((el) => ({
          lat: el.lat,
          lng: el.lon,
          type: el.tags?.amenity || 'other',
        }));
      }
    } catch {
      // proceed gracefully without Overpass counts if rate-limited
    }

    const db = readDb();
    const moderatedReports = db.safetyReports.filter(
      (r) => (r.status === 'verified' || r.status === 'resolved') && r.approximateLat !== null && r.approximateLng !== null,
    );

    const evaluated = rawRoutes.slice(0, 3).map((rt, idx) => {
      const coords: Array<[number, number]> = rt.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const distanceKm = Number((rt.distance / 1000).toFixed(2));
      const durationMin = Math.max(1, Math.round(rt.duration / 60));

      const nearbyReports = moderatedReports.filter(
        (r) => minDistToRouteKm(r.approximateLat!, r.approximateLng!, coords) <= 0.85,
      );
      const policeCount = facilities.filter(
        (f) => f.type === 'police' && minDistToRouteKm(f.lat, f.lng, coords) <= 1.2,
      ).length;
      const hospitalCount = facilities.filter(
        (f) => f.type === 'hospital' && minDistToRouteKm(f.lat, f.lng, coords) <= 1.2,
      ).length;

      // Transparent comparative score (higher is relatively preferable among returned options — NOT a safety guarantee)
      const score = Math.round(
        100 -
          nearbyReports.length * 16 -
          durationMin * 0.4 -
          distanceKm * 0.5 +
          Math.min(policeCount, 4) * 5 +
          Math.min(hospitalCount, 4) * 3,
      );

      return {
        id: `route_${idx + 1}`,
        name: `Route Option ${idx + 1}`,
        distanceKm,
        durationMin,
        coordinates: coords,
        nearbyReportsCount: nearbyReports.length,
        nearbyReportCategories: Array.from(new Set(nearbyReports.map((r) => r.category))),
        nearbyPoliceCount: policeCount,
        nearbyHospitalCount: hospitalCount,
        evaluationScore: score,
        recommended: false,
        explanation:
          nearbyReports.length === 0
            ? `No moderated community reports found within 850m (${policeCount} police, ${hospitalCount} hospitals mapped nearby). Absence of reports does not guarantee safety.`
            : `${nearbyReports.length} moderated community report(s) within 850m (${Array.from(new Set(nearbyReports.map((r) => r.category))).join(', ')}), alongside ${policeCount} police station(s) and ${hospitalCount} hospital(s).`,
      };
    });

    evaluated.sort((a, b) => b.evaluationScore - a.evaluationScore);
    if (evaluated[0]) evaluated[0].recommended = true;

    res.json({
      origin,
      destination: dest,
      routes: evaluated,
      disclaimer:
        'Route recommendations rely on incomplete OpenStreetMap and community-submitted data. SafeHer never guarantees any route is safe—prefer well-lit main roads and stay connected.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Route evaluation failed.';
    res.status(502).json({ error: msg });
  }
});

// ==================== PRIVATE EMERGENCY EVIDENCE VAULT ====================

app.get('/api/vault', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const items = db.evidenceVault
    .filter((v) => v.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ dataBase64: _hidden, ...meta }) => meta);
  res.json({ items });
});

app.post('/api/vault', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(120),
    mediaType: z.enum(['audio', 'photo', 'document']),
    fileName: z.string().trim().min(1).max(160),
    mimeType: z.string().trim().min(3).max(100),
    dataBase64: z.string().min(20).max(5_000_000),
    incidentCode: z.string().max(40).default(''),
    notes: z.string().max(500).default(''),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    recordedAt: z.string().optional(),
    consentConfirmed: z.literal(true, {
      message: 'Please confirm this evidence was recorded or uploaded voluntarily with consent.',
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid evidence item.' });
  }
  const db = readDb();
  const now = new Date().toISOString();
  const approxBytes = Math.round((parsed.data.dataBase64.length * 3) / 4);
  const item = {
    id: generateId('evd'),
    userId: req.user!.id,
    title: parsed.data.title,
    mediaType: parsed.data.mediaType,
    fileName: parsed.data.fileName,
    mimeType: parsed.data.mimeType,
    sizeBytes: approxBytes,
    incidentCode: parsed.data.incidentCode,
    notes: parsed.data.notes,
    latitude: parsed.data.latitude ?? null,
    longitude: parsed.data.longitude ?? null,
    consentConfirmed: true,
    recordedAt: parsed.data.recordedAt || now,
    createdAt: now,
    dataBase64: parsed.data.dataBase64,
  };
  db.evidenceVault.unshift(item);
  saveDb(db);
  const { dataBase64: _hidden, ...meta } = item;
  res.status(201).json({ item: meta });
});

app.get('/api/vault/:id/download', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const item = db.evidenceVault.find((v) => v.id === req.params.id && v.userId === req.user!.id);
  if (!item) return res.status(404).json({ error: 'Evidence item not found.' });
  const rawBase64 = item.dataBase64.includes(',') ? item.dataBase64.split(',')[1] : item.dataBase64;
  const buf = Buffer.from(rawBase64, 'base64');
  res.setHeader('Content-Type', item.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${item.fileName.replace(/[^\w.\-]/g, '_')}"`);
  res.send(buf);
});

app.delete('/api/vault/:id', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const idx = db.evidenceVault.findIndex((v) => v.id === req.params.id && v.userId === req.user!.id);
  if (idx === -1) return res.status(404).json({ error: 'Evidence item not found.' });
  db.evidenceVault.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

// ==================== NOTIFICATIONS & FEEDBACK ====================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  const items = db.userNotifications
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const deliveryLogs = db.notificationLogs
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ notifications: items, deliveryLogs });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const db = readDb();
  db.userNotifications
    .filter((n) => n.userId === req.user!.id)
    .forEach((n) => (n.isRead = true));
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/feedback', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    subject: z.string().trim().min(3).max(140),
    message: z.string().trim().min(10).max(2000),
    category: z.enum(['feedback', 'safety_suggestion']).default('feedback'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback fields.' });
  }
  const db = readDb();
  const item = {
    id: generateId('fb'),
    userId: req.user!.id,
    name: req.user!.fullName,
    email: req.user!.email,
    subject: parsed.data.subject,
    message: parsed.data.message,
    category: parsed.data.category,
    status: 'new' as const,
    adminReply: '',
    createdAt: new Date().toISOString(),
  };
  db.feedbacks.unshift(item);
  saveDb(db);
  res.status(201).json({ feedback: item });
});

// ==================== ADMIN ROUTES ====================

app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
  const db = readDb();
  const standardUsers = db.users.filter((u) => u.role === 'user');
  const totals = {
    users: standardUsers.length,
    activeUsers: standardUsers.filter((u) => u.isActive && !u.isSuspended).length,
    suspendedUsers: standardUsers.filter((u) => u.isSuspended).length,
    sosTotal: db.emergencyIncidents.length,
    sosActive: db.emergencyIncidents.filter((i) => i.status === 'active').length,
    sosResolved: db.emergencyIncidents.filter((i) => i.status === 'resolved').length,
    sosCancelled: db.emergencyIncidents.filter((i) => i.status === 'cancelled').length,
    reportsTotal: db.safetyReports.length,
    reportsVerified: db.safetyReports.filter((r) => r.status === 'verified' || r.status === 'resolved').length,
    reportsPending: db.safetyReports.filter((r) => r.status === 'submitted' || r.status === 'under_review').length,
    notifSent: db.notificationLogs.filter((n) => n.status === 'sent').length,
    notifDemo: db.notificationLogs.filter((n) => n.status === 'logged_demo').length,
    notifFailed: db.notificationLogs.filter((n) => n.status === 'failed').length,
    notifConfirmed: db.notificationLogs.filter((n) => n.status === 'confirmed').length,
    feedbackOpen: db.feedbacks.filter((f) => f.status === 'new').length,
  };

  // Monthly trends built strictly from real database records
  const sosMonthMap = new Map<string, { month: string; alerts: number; resolved: number }>();
  for (const inc of db.emergencyIncidents) {
    const key = inc.startedAt.slice(0, 7);
    const curr = sosMonthMap.get(key) || { month: key, alerts: 0, resolved: 0 };
    curr.alerts += 1;
    if (inc.status === 'resolved') curr.resolved += 1;
    sosMonthMap.set(key, curr);
  }
  const monthlySos = Array.from(sosMonthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  const catMap = new Map<string, number>();
  for (const r of db.safetyReports) {
    catMap.set(r.category, (catMap.get(r.category) || 0) + 1);
  }
  const reportCategories = Array.from(catMap.entries()).map(([category, count]) => ({ category, count }));

  const regMap = new Map<string, number>();
  for (const u of standardUsers) {
    const key = u.createdAt.slice(0, 7);
    regMap.set(key, (regMap.get(key) || 0) + 1);
  }
  const userRegistrations = Array.from(regMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, users]) => ({ month, users }));

  const recentActivity = db.emergencyIncidents
    .slice()
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 10)
    .map((i) => hydrateIncident(db, i, true, false));

  res.json({ totals, monthlySos, reportCategories, userRegistrations, recentActivity });
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const db = readDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const users = db.users
    .filter((u) =>
      !q ? true : u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    )
    .map((u) => {
      const profile = db.userProfiles.find((p) => p.userId === u.id);
      return {
        ...toSafeUser(u),
        city: profile?.city || '',
        state: profile?.state || '',
        contactCount: db.emergencyContacts.filter((c) => c.userId === u.id).length,
        sosCount: db.emergencyIncidents.filter((i) => i.userId === u.id).length,
      };
    });
  res.json({ users });
});

app.post('/api/admin/users/:id/toggle-suspend', requireAdmin, (req: AuthedRequest, res) => {
  const db = readDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.role === 'admin') {
    return res.status(400).json({ error: 'Administrator accounts cannot be suspended here.' });
  }
  target.isSuspended = !target.isSuspended;
  target.suspensionReason = target.isSuspended
    ? String(req.body?.reason || 'Suspended after administrative review.').slice(0, 200)
    : null;
  target.updatedAt = new Date().toISOString();
  if (target.isSuspended) {
    db.sessions = db.sessions.filter((s) => s.userId !== target.id);
  }
  logAudit(
    db,
    req.user!,
    target.isSuspended ? 'SUSPEND_USER' : 'ACTIVATE_USER',
    'user',
    target.id,
    `${target.email} ${target.isSuspended ? 'suspended' : 'reactivated'}.`,
  );
  saveDb(db);
  res.json({ user: toSafeUser(target) });
});

app.get('/api/admin/incidents', requireAdmin, (_req, res) => {
  const db = readDb();
  const incidents = db.emergencyIncidents
    .slice()
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((i) => hydrateIncident(db, i, true, false));
  res.json({ incidents });
});

app.put('/api/admin/incidents/:id/review', requireAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    adminReviewStatus: z.enum(['unreviewed', 'reviewing', 'closed']),
    adminNotes: z.string().max(600).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid review data.' });
  const db = readDb();
  const inc = db.emergencyIncidents.find((i) => i.id === req.params.id);
  if (!inc) return res.status(404).json({ error: 'Incident not found.' });
  inc.adminReviewStatus = parsed.data.adminReviewStatus;
  inc.adminNotes = parsed.data.adminNotes;
  inc.updatedAt = new Date().toISOString();
  logAudit(
    db,
    req.user!,
    'REVIEW_INCIDENT',
    'emergency_incident',
    inc.id,
    `Updated ${inc.incidentCode} review status to ${inc.adminReviewStatus}.`,
  );
  saveDb(db);
  res.json({ incident: hydrateIncident(db, inc, true, false) });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const db = readDb();
  const reports = db.safetyReports
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ evidenceBase64, ...rest }) => ({
      ...rest,
      hasEvidence: Boolean(evidenceBase64),
      reporterName: db.users.find((u) => u.id === rest.userId)?.fullName || 'Unknown',
    }));
  res.json({ reports });
});

app.put('/api/admin/reports/:id/moderate', requireAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['submitted', 'under_review', 'verified', 'rejected', 'resolved']),
    moderatorNotes: z.string().max(500).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid moderation status.' });
  const db = readDb();
  const report = db.safetyReports.find((r) => r.id === req.params.id);
  if (!report) return res.status(404).json({ error: 'Safety report not found.' });
  report.status = parsed.data.status;
  report.moderatorNotes = parsed.data.moderatorNotes;
  report.updatedAt = new Date().toISOString();
  createInAppNotification(
    db,
    report.userId,
    `Safety report status: ${parsed.data.status.replace('_', ' ')}`,
    `Your report for ${report.areaName} was updated by an administrator.`,
    'report',
    report.id,
  );
  logAudit(
    db,
    req.user!,
    'MODERATE_REPORT',
    'safety_report',
    report.id,
    `Set report ${report.id} status to ${parsed.data.status}.`,
  );
  saveDb(db);
  const { evidenceBase64, ...rest } = report;
  res.json({ report: { ...rest, hasEvidence: Boolean(evidenceBase64) } });
});

app.get('/api/admin/notifications', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({ logs: db.notificationLogs.slice(0, 200) });
});

app.get('/api/admin/feedback', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({ feedbacks: db.feedbacks });
});

app.put('/api/admin/feedback/:id', requireAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['new', 'reviewed', 'resolved']),
    adminReply: z.string().max(600).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid feedback update.' });
  const db = readDb();
  const fb = db.feedbacks.find((f) => f.id === req.params.id);
  if (!fb) return res.status(404).json({ error: 'Feedback record not found.' });
  fb.status = parsed.data.status;
  fb.adminReply = parsed.data.adminReply;
  logAudit(db, req.user!, 'UPDATE_FEEDBACK', 'feedback', fb.id, `Marked feedback ${fb.id} as ${fb.status}.`);
  saveDb(db);
  res.json({ feedback: fb });
});

app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({ logs: db.adminAuditLogs.slice(0, 200) });
});

app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  const db = readDb();
  res.json({ settings: db.systemSettings });
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
  const schema = z.object({
    maxContactsPerUser: z.number().int().min(1).max(15),
    defaultCountdownSec: z.number().int().min(0).max(15),
    defaultGracePeriodMin: z.number().int().min(5).max(120),
    defaultLocationIntervalSec: z.number().int().min(5).max(120),
    emergencyHelplineNumber: z.string().trim().min(2).max(12),
    womenHelplineNumber: z.string().trim().min(2).max(12),
    allowCommunityMap: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid system settings.' });
  const db = readDb();
  Object.assign(db.systemSettings, parsed.data, { updatedAt: new Date().toISOString() });
  logAudit(db, req.user!, 'UPDATE_SETTINGS', 'system_settings', 'global', 'Updated global application settings.');
  saveDb(db);
  res.json({ settings: db.systemSettings });
});

app.get('/api/admin/export/:type', requireAdmin, (req, res) => {
  const db = readDb();
  const type = req.params.type;
  if (type === 'incidents') {
    const header = 'IncidentCode,UserName,Type,Activation,Status,ReviewStatus,Latitude,Longitude,StartedAt,EndedAt';
    const rows = db.emergencyIncidents.map((i) => {
      const u = db.users.find((x) => x.id === i.userId);
      return [
        i.incidentCode,
        u?.fullName || '',
        i.emergencyType,
        i.activationMethod,
        i.status,
        i.adminReviewStatus,
        i.latitude ?? '',
        i.longitude ?? '',
        i.startedAt,
        i.endedAt ?? '',
      ]
        .map(csvEscape)
        .join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="safeher-incidents.csv"');
    return res.send([header, ...rows].join('\n'));
  }
  if (type === 'reports') {
    const header = 'ReportID,Category,AreaName,City,IncidentDate,Status,DuplicateOf,CreatedAt';
    const rows = db.safetyReports.map((r) =>
      [r.id, r.category, r.areaName, r.city, r.incidentDate, r.status, r.duplicateOfId ?? '', r.createdAt]
        .map(csvEscape)
        .join(','),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="safeher-safety-reports.csv"');
    return res.send([header, ...rows].join('\n'));
  }
  return res.status(400).json({ error: 'Unknown export type.' });
});

// ==================== VITE / STATIC SERVING ====================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SafeHer server running on http://localhost:${PORT}`);
  });
}

startServer();
