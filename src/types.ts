export type UserRole = 'user' | 'admin';

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  isSuspended: boolean;
  suspensionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  userId: string;
  dateOfBirth: string;
  city: string;
  state: string;
  address: string;
  bloodGroup: string;
  medicalNote: string;
  photoDataUrl: string | null;
  emergencyContactConsent: boolean;
  termsAccepted: boolean;
  updatedAt: string;
}

export interface UserPrivacySetting {
  userId: string;
  shareLiveLocationOnSos: boolean;
  allowGuardianHistoryAccess: boolean;
  locationUpdateIntervalSec: number;
  sosCountdownSec: number;
  shakeDetectionEnabled: boolean;
  shakeThreshold: number;
  discordWebhookUrl?: string;
  voiceActivationEnabled: boolean;
  dataRetentionDays: number;
  emailAlertsEnabled: boolean;
  inAppAlertsEnabled: boolean;
  discreetTripleTapEnabled?: boolean;
  discreetCancelPin?: string;
  escalationWindowSec?: number;
  updatedAt: string;
}

export interface EmergencyContact {
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  relationship: string;
  priority: number;
  isPrimary: boolean;
  verificationStatus: 'pending' | 'verified';
  createdAt: string;
  updatedAt: string;
}

export interface LocationLog {
  id: string;
  userId: string;
  emergencyId: string | null;
  journeyId: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  trackingStatus: 'active' | 'stopped';
  createdAt: string;
}

export interface ContactAcknowledgement {
  id: string;
  emergencyId: string;
  contactId: string | null;
  contactName: string;
  note: string;
  acknowledgedAt: string;
}

export interface NotificationLog {
  id: string;
  userId: string;
  emergencyId: string | null;
  journeyId: string | null;
  recipientName: string;
  recipientTarget: string;
  channel: 'in_app' | 'email' | 'sms' | 'push';
  messageType: string;
  status: 'pending' | 'sending' | 'sent' | 'delivered' | 'logged_demo' | 'failed' | 'not_configured' | 'confirmed';
  providerResponse: string;
  providerMessageSid?: string | null;
  retryCount: number;
  createdAt: string;
}

export interface EmergencyIncident {
  id: string;
  incidentCode: string;
  userId: string;
  userName?: string;
  userPhone?: string;
  emergencyType: string;
  activationMethod: 'manual' | 'shake' | 'voice' | 'secret_gesture' | 'journey_escalation';
  status: 'active' | 'resolved' | 'cancelled';
  adminReviewStatus: 'unreviewed' | 'reviewing' | 'closed';
  adminNotes: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  mapUrl: string | null;
  shareToken: string;
  messageText: string;
  escalationTier?: number;
  escalationHistory?: Array<{ tier: number; label: string; recipients: string[]; triggeredAt: string }>;
  startedAt: string;
  endedAt: string | null;
  updatedAt: string;
  acknowledgements?: ContactAcknowledgement[];
  notifications?: NotificationLog[];
  locations?: LocationLog[];
}

export interface Journey {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  journeyDate: string;
  expectedDeparture: string;
  expectedArrival: string;
  gracePeriodMin: number;
  description: string;
  status: 'planned' | 'active' | 'check_in_due' | 'unconfirmed' | 'completed' | 'cancelled';
  contactIds: string[];
  contacts?: Array<{ id: string; name: string; phone: string; relationship: string }>;
  startedAt: string | null;
  checkedInAt: string | null;
  lastCheckInPingAt?: string | null;
  escalatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReportCategory =
  | 'Harassment'
  | 'Stalking'
  | 'Poor lighting'
  | 'Suspicious activity'
  | 'Unsafe public transport area'
  | 'Isolated location'
  | 'Other safety concern';

export type ReportStatus = 'submitted' | 'under_review' | 'verified' | 'rejected' | 'resolved';

export interface SafetyReport {
  id: string;
  userId: string;
  reporterName?: string;
  category: ReportCategory;
  areaName: string;
  city: string;
  description: string;
  incidentDate: string;
  latitude: number | null;
  longitude: number | null;
  approximateLat: number | null;
  approximateLng: number | null;
  evidenceFileName: string | null;
  evidenceMime: string | null;
  hasEvidence: boolean;
  consentConfirmed: boolean;
  status: ReportStatus;
  moderatorNotes: string;
  duplicateOfId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'sos' | 'journey' | 'report' | 'contact' | 'system' | 'safety';
  relatedId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  category: 'feedback' | 'contact_inquiry' | 'safety_suggestion';
  status: 'new' | 'reviewed' | 'resolved';
  adminReply: string;
  createdAt: string;
}

export interface SafetyGuideline {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  emergencySteps: string[];
  isPublished: boolean;
  updatedAt: string;
}

export interface AdminAuditLog {
  id: string;
  adminUserId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface SystemSettings {
  maxContactsPerUser: number;
  defaultCountdownSec: number;
  defaultGracePeriodMin: number;
  defaultLocationIntervalSec: number;
  emergencyHelplineNumber: string;
  womenHelplineNumber: string;
  emailMode: 'demo_console' | 'smtp_unconfigured';
  smsMode: 'fallback_sms_uri' | 'provider_unconfigured';
  pushMode: 'disabled' | 'optional_fcm';
  allowCommunityMap: boolean;
  updatedAt: string;
}

export type AssistantLanguage = 'en' | 'kn' | 'hi';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language?: AssistantLanguage;
  urgency?: 'normal' | 'high';
  intent?: string;
  suggestedPage?: { label: string; route: string } | null;
  source?: 'rule_based' | 'gemini_ai';
  createdAt: string;
}

export interface EvidenceVaultItem {
  id: string;
  userId: string;
  title: string;
  mediaType: 'audio' | 'photo' | 'document';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  incidentCode: string;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  consentConfirmed: boolean;
  recordedAt: string;
  createdAt: string;
}

export interface HeatmapZone {
  id: string;
  lat: number;
  lng: number;
  areaName: string;
  city: string;
  reportCount: number;
  level: 'high' | 'moderate' | 'low';
  categories: string[];
  latestDate: string;
  descriptions: string[];
}

export interface SafeRouteOption {
  id: string;
  name: string;
  distanceKm: number;
  durationMin: number;
  coordinates: Array<[number, number]>;
  nearbyReportsCount: number;
  nearbyReportCategories: string[];
  nearbyPoliceCount: number;
  nearbyHospitalCount: number;
  evaluationScore: number;
  recommended: boolean;
  explanation: string;
}

export type NearbyServiceCategory =
  | 'police'
  | 'hospital'
  | 'ambulance'
  | 'fire_station'
  | 'women_support'
  | 'medical_center';

export interface NearbyServiceItem {
  id: string;
  name: string;
  category: NearbyServiceCategory;
  categoryLabel: string;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  distanceKm: number;
  directionsUrl: string;
}

export interface DashboardSummary {
  activeEmergency: EmergencyIncident | null;
  contactCount: number;
  verifiedContactCount: number;
  totalEmergencies: number;
  activeJourney: Journey | null;
  unreadNotifications: number;
  recentEmergencies: EmergencyIncident[];
  recentNotifications: UserNotification[];
  myReportCount: number;
}

export interface AdminAnalytics {
  totals: {
    users: number;
    activeUsers: number;
    suspendedUsers: number;
    sosTotal: number;
    sosActive: number;
    sosResolved: number;
    sosCancelled: number;
    reportsTotal: number;
    reportsVerified: number;
    reportsPending: number;
    notifSent: number;
    notifDemo: number;
    notifFailed: number;
    notifConfirmed: number;
    feedbackOpen: number;
  };
  monthlySos: Array<{ month: string; alerts: number; resolved: number }>;
  reportCategories: Array<{ category: string; count: number }>;
  userRegistrations: Array<{ month: string; users: number }>;
  recentActivity: EmergencyIncident[];
}
