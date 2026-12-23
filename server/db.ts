import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdminAuditLog,
  ContactAcknowledgement,
  EmergencyContact,
  EmergencyIncident,
  EvidenceVaultItem,
  FeedbackItem,
  Journey,
  LocationLog,
  NotificationLog,
  ReportCategory,
  SafetyGuideline,
  SafetyReport,
  SystemSettings,
  UserNotification,
  UserPrivacySetting,
  UserProfile,
  UserRole,
} from '../src/types.ts';

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
  isSuspended: boolean;
  suspensionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface PasswordResetRecord {
  token: string;
  userId: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface JourneyContactRecord {
  id: string;
  journeyId: string;
  contactId: string;
}

export interface StoredSafetyReport extends Omit<SafetyReport, 'hasEvidence' | 'reporterName'> {
  evidenceBase64: string | null;
}

export interface StoredEvidenceVaultItem extends EvidenceVaultItem {
  dataBase64: string;
}

export interface DatabaseSchema {
  users: UserRecord[];
  userProfiles: UserProfile[];
  userPrivacySettings: UserPrivacySetting[];
  emergencyContacts: EmergencyContact[];
  emergencyIncidents: EmergencyIncident[];
  locationLogs: LocationLog[];
  journeys: Array<Omit<Journey, 'contactIds' | 'contacts'>>;
  journeyContacts: JourneyContactRecord[];
  safetyReports: StoredSafetyReport[];
  notificationLogs: NotificationLog[];
  userNotifications: UserNotification[];
  contactAcknowledgements: ContactAcknowledgement[];
  feedbacks: FeedbackItem[];
  safetyGuidelines: SafetyGuideline[];
  adminAuditLogs: AdminAuditLog[];
  evidenceVault: StoredEvidenceVaultItem[];
  sessions: SessionRecord[];
  passwordResets: PasswordResetRecord[];
  systemSettings: SystemSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'safeher.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateIncidentCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SH-${datePart}-${randPart}`;
}

export function generateShareToken(): string {
  return crypto.randomBytes(20).toString('hex');
}

export function approximateCoord(val: number | null): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  // Round to ~350-450m grid for privacy-conscious community reporting
  return Math.round(val * 250) / 250;
}

function buildSeedDb(): DatabaseSchema {
  const now = new Date();
  const iso = (daysAgo = 0, minsAgo = 0) =>
    new Date(now.getTime() - daysAgo * 86400000 - minsAgo * 60000).toISOString();

  const adminId = 'usr_admin_safeher';
  const userId = 'usr_demo_ananya';
  const user2Id = 'usr_demo_kavya';

  const guidelines: SafetyGuideline[] = [
    {
      id: 'guide_immediate',
      title: 'Immediate Actions If You Feel Followed',
      category: 'Personal Safety',
      summary: 'Move toward populated, well-lit spaces and trigger an alert before entering isolated areas.',
      content:
        'Do not head directly home if you suspect someone is following you. Cross the street twice to confirm intent, enter an open store, pharmacy, metro station, or security booth, and keep your phone unlocked to call 112 or trigger SafeHer SOS.',
      emergencySteps: [
        'Walk into the nearest well-lit public venue or staffed security desk.',
        'Trigger SafeHer SOS or call India emergency helpline 112 directly.',
        'Share live location with at least one trusted contact while staying near people.',
        'Note clothing, direction, or vehicle registration only from a safe distance.',
      ],
      isPublished: true,
      updatedAt: iso(12),
    },
    {
      id: 'guide_transit',
      title: 'Public Transit and Cab Safety Checklist',
      category: 'Travel & Commute',
      summary: 'Verify driver details, sit near exits or staffed compartments, and share your active journey plan.',
      content:
        'Before boarding a cab or auto, match the license plate with your booking app and verbally ask who the ride is for. Sit in the rear seat opposite the driver, keep door child-locks checked when possible, and log your expected arrival time in SafeHer Journey Monitoring.',
      emergencySteps: [
        'Verify plate number and share trip details with a guardian before departure.',
        'Track the route periodically on your map; speak up or ask to stop in a busy area if deviated.',
        'Check in with SafeHer when you reach safely so contacts are notified.',
      ],
      isPublished: true,
      updatedAt: iso(10),
    },
    {
      id: 'guide_digital',
      title: 'Location Privacy and Responsible Sharing',
      category: 'Digital Privacy',
      summary: 'Control who sees your coordinates and end active emergency sharing promptly once safe.',
      content:
        'Browser GPS sharing works only while SafeHer is open in a supported browser with permission granted. Share guardian links only with trusted contacts, avoid posting real-time itineraries publicly, and always press Mark Myself Safe to stop tracking when the situation concludes.',
      emergencySteps: [
        'Review your Emergency Contacts list every month to keep phone numbers current.',
        'Keep SOS countdown set to 3–5 seconds to prevent accidental alerts while staying fast.',
        'Disable voice or shake triggers in Privacy Settings when not needed.',
      ],
      isPublished: true,
      updatedAt: iso(8),
    },
    {
      id: 'guide_helplines',
      title: 'Official Emergency Helplines (India)',
      category: 'Emergency Helplines',
      summary: 'Quick reference numbers for police, ambulance, women helpline, and cyber safety.',
      content:
        'SafeHer does not replace official emergency dispatch. Always contact official authorities directly during urgent life-safety emergencies. National Emergency Response Support System (112) connects to police, fire, and ambulance services nationwide.',
      emergencySteps: [
        '112 — National Emergency Helpline (Police, Fire, Ambulance).',
        '181 — Women Helpline (24x7 Domestic & Distress Support).',
        '1091 — Women Police Helpline (Direct Police Assistance).',
        '108 / 102 — Emergency Ambulance Services.',
        '1930 — National Cyber Crime Helpline.',
      ],
      isPublished: true,
      updatedAt: iso(5),
    },
  ];

  const c1Id = 'cnt_demo_mother';
  const c2Id = 'cnt_demo_sister';
  const c3Id = 'cnt_demo_friend';

  const incResolvedId = 'inc_demo_resolved_1';
  const incResolved2Id = 'inc_demo_resolved_2';
  const share1 = generateShareToken();
  const share2 = generateShareToken();

  const reports: StoredSafetyReport[] = [
    {
      id: 'rep_demo_1',
      userId: user2Id,
      category: 'Poor lighting',
      areaName: 'KR Puram Metro Underpass Footpath',
      city: 'Bengaluru',
      description: 'Four consecutive streetlamps near the east pedestrian ramp are non-functional after 7 PM, making visibility very low.',
      incidentDate: iso(14).slice(0, 10),
      latitude: 13.0012,
      longitude: 77.6754,
      approximateLat: approximateCoord(13.0012),
      approximateLng: approximateCoord(77.6754),
      evidenceFileName: null,
      evidenceMime: null,
      evidenceBase64: null,
      consentConfirmed: true,
      status: 'verified',
      moderatorNotes: 'Approved for community map with approximate coordinates. No personal data exposed.',
      duplicateOfId: null,
      createdAt: iso(14),
      updatedAt: iso(13),
    },
    {
      id: 'rep_demo_2',
      userId,
      category: 'Unsafe public transport area',
      areaName: 'Indiranagar 100ft Rd Late Bus Stop',
      city: 'Bengaluru',
      description: 'Bus shelter has no lighting and limited evening crowd after 9:30 PM; recommend waiting near the adjacent staffed shop.',
      incidentDate: iso(9).slice(0, 10),
      latitude: 12.9719,
      longitude: 77.6412,
      approximateLat: approximateCoord(12.9719),
      approximateLng: approximateCoord(77.6412),
      evidenceFileName: null,
      evidenceMime: null,
      evidenceBase64: null,
      consentConfirmed: true,
      status: 'verified',
      moderatorNotes: 'Verified general location concern for commuter awareness.',
      duplicateOfId: null,
      createdAt: iso(9),
      updatedAt: iso(8),
    },
    {
      id: 'rep_demo_3',
      userId: user2Id,
      category: 'Isolated location',
      areaName: 'Outer Ring Service Lane Behind Tech Park',
      city: 'Bengaluru',
      description: 'Long unstaffed stretch with construction barricades; prefer the main illuminated avenue after dusk.',
      incidentDate: iso(4).slice(0, 10),
      latitude: 12.9352,
      longitude: 77.6901,
      approximateLat: approximateCoord(12.9352),
      approximateLng: approximateCoord(77.6901),
      evidenceFileName: null,
      evidenceMime: null,
      evidenceBase64: null,
      consentConfirmed: true,
      status: 'under_review',
      moderatorNotes: 'Pending review before publishing on community map.',
      duplicateOfId: null,
      createdAt: iso(4),
      updatedAt: iso(4),
    },
  ];

  return {
    users: [
      {
        id: adminId,
        fullName: 'SafeHer Administrator',
        email: 'admin@safeher.local',
        phone: '+919800000001',
        role: 'admin',
        passwordHash: hashPassword('SafeHerAdmin#2026'),
        isActive: true,
        isSuspended: false,
        suspensionReason: null,
        createdAt: iso(60),
        updatedAt: iso(2),
      },
      {
        id: userId,
        fullName: 'Ananya Rao',
        email: 'ananya@safeher.local',
        phone: '+919845012345',
        role: 'user',
        passwordHash: hashPassword('SafeHerUser#2026'),
        isActive: true,
        isSuspended: false,
        suspensionReason: null,
        createdAt: iso(35),
        updatedAt: iso(1),
      },
      {
        id: user2Id,
        fullName: 'Kavya Nair',
        email: 'kavya@safeher.local',
        phone: '+919845067890',
        role: 'user',
        passwordHash: hashPassword('SafeHerUser#2026'),
        isActive: true,
        isSuspended: false,
        suspensionReason: null,
        createdAt: iso(21),
        updatedAt: iso(4),
      },
    ],
    userProfiles: [
      {
        userId: adminId,
        dateOfBirth: '',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: 'SafeHer Operations Desk',
        bloodGroup: '',
        medicalNote: '',
        photoDataUrl: null,
        emergencyContactConsent: true,
        termsAccepted: true,
        updatedAt: iso(60),
      },
      {
        userId,
        dateOfBirth: '2003-04-18',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: 'Jayanagar 4th Block',
        bloodGroup: 'O+',
        medicalNote: 'No known allergies.',
        photoDataUrl: null,
        emergencyContactConsent: true,
        termsAccepted: true,
        updatedAt: iso(10),
      },
      {
        userId: user2Id,
        dateOfBirth: '2002-09-12',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: 'Indiranagar',
        bloodGroup: 'B+',
        medicalNote: '',
        photoDataUrl: null,
        emergencyContactConsent: true,
        termsAccepted: true,
        updatedAt: iso(21),
      },
    ],
    userPrivacySettings: [
      {
        userId: adminId,
        shareLiveLocationOnSos: true,
        allowGuardianHistoryAccess: false,
        locationUpdateIntervalSec: 15,
        sosCountdownSec: 5,
        shakeDetectionEnabled: false,
        shakeThreshold: 22,
        voiceActivationEnabled: false,
        dataRetentionDays: 90,
        emailAlertsEnabled: true,
        inAppAlertsEnabled: true,
        updatedAt: iso(60),
      },
      {
        userId,
        shareLiveLocationOnSos: true,
        allowGuardianHistoryAccess: false,
        locationUpdateIntervalSec: 15,
        sosCountdownSec: 5,
        shakeDetectionEnabled: false,
        shakeThreshold: 22,
        voiceActivationEnabled: false,
        dataRetentionDays: 90,
        emailAlertsEnabled: true,
        inAppAlertsEnabled: true,
        updatedAt: iso(10),
      },
      {
        userId: user2Id,
        shareLiveLocationOnSos: true,
        allowGuardianHistoryAccess: false,
        locationUpdateIntervalSec: 15,
        sosCountdownSec: 5,
        shakeDetectionEnabled: false,
        shakeThreshold: 22,
        voiceActivationEnabled: false,
        dataRetentionDays: 90,
        emailAlertsEnabled: true,
        inAppAlertsEnabled: true,
        updatedAt: iso(21),
      },
    ],
    emergencyContacts: [
      {
        id: c1Id,
        userId,
        name: 'Meera Rao',
        phone: '+919845111222',
        email: 'meera.rao@example.com',
        relationship: 'Mother',
        priority: 1,
        isPrimary: true,
        verificationStatus: 'verified',
        createdAt: iso(34),
        updatedAt: iso(34),
      },
      {
        id: c2Id,
        userId,
        name: 'Divya Rao',
        phone: '+919845333444',
        email: 'divya.rao@example.com',
        relationship: 'Sister',
        priority: 2,
        isPrimary: false,
        verificationStatus: 'verified',
        createdAt: iso(30),
        updatedAt: iso(30),
      },
      {
        id: c3Id,
        userId,
        name: 'Riya Menon',
        phone: '+919845555666',
        email: 'riya.m@example.com',
        relationship: 'Friend',
        priority: 3,
        isPrimary: false,
        verificationStatus: 'pending',
        createdAt: iso(12),
        updatedAt: iso(12),
      },
    ],
    emergencyIncidents: [
      {
        id: incResolvedId,
        incidentCode: 'SH-DEMO-1001',
        userId,
        emergencyType: 'Manual SOS Alert',
        activationMethod: 'manual',
        status: 'resolved',
        adminReviewStatus: 'closed',
        adminNotes: 'Drill alert reviewed and marked closed.',
        latitude: 12.9298,
        longitude: 77.5831,
        accuracy: 24,
        mapUrl: 'https://www.openstreetmap.org/?mlat=12.9298&mlon=77.5831#map=16/12.9298/77.5831',
        shareToken: share1,
        messageText:
          'EMERGENCY ALERT!\n\nI may be in danger and need assistance.\n\nName: Ananya Rao\nLocation: 12.92980, 77.58310\nMap: https://www.openstreetmap.org/?mlat=12.9298&mlon=77.5831#map=16/12.9298/77.5831\nIncident ID: SH-DEMO-1001\n\nPlease try to contact me and provide assistance.\n\nThis is an automated emergency notification from SafeHer.',
        startedAt: iso(18, 45),
        endedAt: iso(18, 25),
        updatedAt: iso(18, 25),
      },
      {
        id: incResolved2Id,
        incidentCode: 'SH-DEMO-1002',
        userId: user2Id,
        emergencyType: 'Uncomfortable Situation',
        activationMethod: 'manual',
        status: 'resolved',
        adminReviewStatus: 'reviewing',
        adminNotes: 'User marked safe after reaching metro station.',
        latitude: 12.9784,
        longitude: 77.6408,
        accuracy: 38,
        mapUrl: 'https://www.openstreetmap.org/?mlat=12.9784&mlon=77.6408#map=16/12.9784/77.6408',
        shareToken: share2,
        messageText:
          'EMERGENCY ALERT!\n\nI may be in danger and need assistance.\n\nName: Kavya Nair\nLocation: 12.97840, 77.64080\nMap: https://www.openstreetmap.org/?mlat=12.9784&mlon=77.6408#map=16/12.9784/77.6408\nIncident ID: SH-DEMO-1002\n\nPlease try to contact me and provide assistance.\n\nThis is an automated emergency notification from SafeHer.',
        startedAt: iso(6, 30),
        endedAt: iso(6, 12),
        updatedAt: iso(6, 12),
      },
    ],
    locationLogs: [
      {
        id: 'loc_demo_1',
        userId,
        emergencyId: incResolvedId,
        journeyId: null,
        latitude: 12.9298,
        longitude: 77.5831,
        accuracy: 24,
        trackingStatus: 'stopped',
        createdAt: iso(18, 45),
      },
      {
        id: 'loc_demo_2',
        userId: user2Id,
        emergencyId: incResolved2Id,
        journeyId: null,
        latitude: 12.9784,
        longitude: 77.6408,
        accuracy: 38,
        trackingStatus: 'stopped',
        createdAt: iso(6, 30),
      },
    ],
    journeys: [
      {
        id: 'jrn_demo_1',
        userId,
        origin: 'Christ University Campus',
        destination: 'Jayanagar 4th Block',
        journeyDate: iso(3).slice(0, 10),
        expectedDeparture: '18:30',
        expectedArrival: '19:15',
        gracePeriodMin: 15,
        description: 'Evening return commute by metro and short walk.',
        status: 'completed',
        startedAt: iso(3, 180),
        checkedInAt: iso(3, 138),
        escalatedAt: null,
        createdAt: iso(3, 200),
        updatedAt: iso(3, 138),
      },
    ],
    journeyContacts: [
      { id: 'jc_demo_1', journeyId: 'jrn_demo_1', contactId: c1Id },
      { id: 'jc_demo_2', journeyId: 'jrn_demo_1', contactId: c2Id },
    ],
    safetyReports: reports,
    notificationLogs: [
      {
        id: 'nlog_demo_1',
        userId,
        emergencyId: incResolvedId,
        journeyId: null,
        recipientName: 'Meera Rao',
        recipientTarget: 'meera.rao@example.com',
        channel: 'email',
        messageType: 'sos_activation',
        status: 'logged_demo',
        providerResponse: 'Demo email backend logged payload (SMTP not configured).',
        retryCount: 0,
        createdAt: iso(18, 45),
      },
      {
        id: 'nlog_demo_2',
        userId,
        emergencyId: incResolvedId,
        journeyId: null,
        recipientName: 'Meera Rao',
        recipientTarget: '+919845111222',
        channel: 'sms',
        messageType: 'sos_activation',
        status: 'failed',
        providerResponse: 'SMS gateway not configured. Use sms: URI fallback on device.',
        retryCount: 0,
        createdAt: iso(18, 45),
      },
      {
        id: 'nlog_demo_3',
        userId,
        emergencyId: incResolvedId,
        journeyId: null,
        recipientName: 'Divya Rao',
        recipientTarget: 'divya.rao@example.com',
        channel: 'email',
        messageType: 'sos_resolved',
        status: 'confirmed',
        providerResponse: 'Guardian confirmed receipt via secure link.',
        retryCount: 0,
        createdAt: iso(18, 25),
      },
    ],
    userNotifications: [
      {
        id: 'unot_demo_1',
        userId,
        title: 'Emergency SH-DEMO-1001 resolved',
        body: 'You marked yourself safe. Tracking stopped and contacts were notified.',
        type: 'sos',
        relatedId: incResolvedId,
        isRead: false,
        createdAt: iso(18, 25),
      },
      {
        id: 'unot_demo_2',
        userId,
        title: 'Community report published',
        body: 'Your unsafe area report for Indiranagar 100ft Rd Late Bus Stop was verified.',
        type: 'report',
        relatedId: 'rep_demo_2',
        isRead: false,
        createdAt: iso(8),
      },
    ],
    contactAcknowledgements: [
      {
        id: 'ack_demo_1',
        emergencyId: incResolvedId,
        contactId: c1Id,
        contactName: 'Meera Rao',
        note: 'Saw alert and called you immediately.',
        acknowledgedAt: iso(18, 42),
      },
    ],
    feedbacks: [
      {
        id: 'fb_demo_1',
        userId,
        name: 'Ananya Rao',
        email: 'ananya@safeher.local',
        subject: 'Quick SOS workflow is clear',
        message: 'The 5-second countdown before SOS gives good peace of mind against accidental taps.',
        category: 'feedback',
        status: 'new',
        adminReply: '',
        createdAt: iso(5),
      },
    ],
    safetyGuidelines: guidelines,
    adminAuditLogs: [
      {
        id: 'aud_demo_1',
        adminUserId: adminId,
        adminEmail: 'admin@safeher.local',
        action: 'VERIFY_REPORT',
        targetType: 'safety_report',
        targetId: 'rep_demo_1',
        details: 'Verified poor lighting report near KR Puram Metro Underpass Footpath.',
        createdAt: iso(13),
      },
    ],
    evidenceVault: [],
    sessions: [],
    passwordResets: [],
    systemSettings: {
      maxContactsPerUser: 5,
      defaultCountdownSec: 5,
      defaultGracePeriodMin: 15,
      defaultLocationIntervalSec: 15,
      emergencyHelplineNumber: '112',
      womenHelplineNumber: '181',
      emailMode: 'demo_console',
      smsMode: 'fallback_sms_uri',
      pushMode: 'disabled',
      allowCommunityMap: true,
      updatedAt: iso(30),
    },
  };
}

let cachedDb: DatabaseSchema | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  ensureDir();
  if (!fs.existsSync(DB_PATH)) {
    const seed = buildSeedDb();
    cachedDb = seed;
    saveDb(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (!Array.isArray(parsed.evidenceVault)) {
      parsed.evidenceVault = [];
    }
    cachedDb = parsed;
    return cachedDb;
  } catch {
    const seed = buildSeedDb();
    cachedDb = seed;
    saveDb(seed);
    return seed;
  }
}

export function saveDb(db: DatabaseSchema): void {
  ensureDir();
  cachedDb = db;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function toSafeUser(u: UserRecord) {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    isSuspended: u.isSuspended,
    suspensionReason: u.suspensionReason,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

export function checkDuplicateReport(
  db: DatabaseSchema,
  category: ReportCategory,
  city: string,
  areaName: string,
  lat: number | null,
  lng: number | null,
): string | null {
  const normArea = areaName.trim().toLowerCase();
  const normCity = city.trim().toLowerCase();
  for (const r of db.safetyReports) {
    if (r.status === 'rejected') continue;
    if (r.category !== category || r.city.trim().toLowerCase() !== normCity) continue;
    if (r.areaName.trim().toLowerCase() === normArea) return r.id;
    if (
      lat !== null &&
      lng !== null &&
      r.latitude !== null &&
      r.longitude !== null &&
      Math.abs(r.latitude - lat) < 0.002 &&
      Math.abs(r.longitude - lng) < 0.002
    ) {
      return r.id;
    }
  }
  return null;
}

export function logAudit(
  db: DatabaseSchema,
  admin: UserRecord,
  action: string,
  targetType: string,
  targetId: string,
  details: string,
) {
  db.adminAuditLogs.unshift({
    id: generateId('aud'),
    adminUserId: admin.id,
    adminEmail: admin.email,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  });
}

export function buildSosMessage(params: {
  userName: string;
  latitude: number | null;
  longitude: number | null;
  mapUrl: string | null;
  incidentCode: string;
  timestamp: string;
}): string {
  const locLine =
    params.latitude !== null && params.longitude !== null
      ? `${params.latitude.toFixed(5)}, ${params.longitude.toFixed(5)}`
      : 'Unavailable (GPS permission denied or signal unavailable)';
  const mapLine = params.mapUrl || 'Unavailable without GPS coordinates';
  return [
    'EMERGENCY ALERT!',
    '',
    'I may be in danger and need assistance.',
    '',
    `Name: ${params.userName}`,
    `Location: ${locLine}`,
    `Map: ${mapLine}`,
    `Time: ${new Date(params.timestamp).toLocaleString('en-IN')}`,
    `Incident ID: ${params.incidentCode}`,
    '',
    'Please try to contact me and provide assistance.',
    '',
    'This is an automated emergency notification from SafeHer.',
  ].join('\n');
}
