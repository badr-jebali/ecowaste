// TypeScript interfaces for the Waste Platform API contract (docs/API.md).

export type Role = 'CITIZEN' | 'ADMIN' | 'OPERATOR';

export type ReportStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'VALIDATED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED';

export type InterventionStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type CollectionPointType = 'RECYCLING_CENTER' | 'COLLECTION_POINT' | 'DROP_OFF' | 'WASTE_BIN';

export type ScheduleStatus = 'SCHEDULED' | 'CANCELLED';

export type CampaignStatus = 'DRAFT' | 'PUBLISHED' | 'DEACTIVATED';

export type NotificationType = 'REPORT' | 'INTERVENTION' | 'SCHEDULE' | 'CAMPAIGN' | 'SYSTEM';

export interface ApiErrorItem {
  field: string;
  message: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  unreadCount?: number;
}

export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  sortingInstructions: string;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRef {
  id: number;
  name: string;
}

export interface CategoryDeleteResult {
  deactivated: boolean;
  category?: Category;
}

export interface CollectionPoint {
  id: number;
  name: string;
  description: string | null;
  address: string;
  latitude: number;
  longitude: number;
  type: CollectionPointType;
  isActive: boolean;
  distanceKm?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionPointDeleteResult {
  deleted?: boolean;
  deactivated?: boolean;
}

export interface Schedule {
  id: number;
  title: string;
  area: string;
  collectionDate: string;
  startTime: string;
  endTime: string;
  wasteCategoryId: number | null;
  wasteCategory: CategoryRef | null;
  notes: string | null;
  status: ScheduleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReportImage {
  id: number;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ReportCitizen {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
}

export interface ReportOperator {
  id: number;
  firstName: string;
  lastName: string;
}

export interface Report {
  id: number;
  description: string | null;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  adminNote: string | null;
  categoryId: number;
  category: CategoryRef | null;
  citizenId: number;
  citizen: ReportCitizen | null;
  assignedOperatorId: number | null;
  assignedOperator: ReportOperator | null;
  images: ReportImage[];
  createdAt: string;
  updatedAt: string;
}

export interface ReportInterventionSummary {
  id: number;
  status: InterventionStatus;
  plannedDate: string;
  operator: ReportOperator | null;
  notes: string | null;
  completionDate: string | null;
}

export interface ReportDetail extends Report {
  intervention: ReportInterventionSummary | null;
}

export interface ReportStatusUpdate {
  status: ReportStatus;
  note?: string;
}

export interface InterventionReport {
  id: number;
  status: ReportStatus;
  description: string | null;
  latitude: number;
  longitude: number;
  category: CategoryRef | null;
  citizen: ReportOperator | null;
  images: ReportImage[];
}

export interface Intervention {
  id: number;
  reportId: number;
  operatorId: number;
  operator: ReportOperator & { email?: string } | null;
  report: InterventionReport | null;
  plannedDate: string;
  status: InterventionStatus;
  notes: string | null;
  completionDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InterventionStatusUpdate {
  status: InterventionStatus;
  notes?: string;
}

export interface CampaignCreator {
  id: number;
  firstName: string;
  lastName: string;
}

export interface Campaign {
  id: number;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  imageUrl: string | null;
  status: CampaignStatus;
  participantsCount: number;
  joined: boolean;
  createdBy: CampaignCreator | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignParticipant {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  joinedAt: string;
}

export interface Indicator {
  id: number;
  objectiveId: number;
  name: string;
  description: string | null;
  unit: string | null;
  targetValue: number;
  currentValue: number;
  period: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Objective {
  id: number;
  title: string;
  description: string | null;
  period: string;
  startDate: string | null;
  endDate: string | null;
  indicators: Indicator[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStatistics {
  reports: {
    total: number;
    pending: number;
    underReview: number;
    validated: number;
    assigned: number;
    inProgress: number;
    resolved: number;
    rejected: number;
  };
  collectionPoints: { total: number; active: number };
  interventions: { total: number; planned: number; inProgress: number; completed: number; cancelled: number };
  campaigns: {
    total: number;
    active: number;
    published: number;
    draft: number;
    deactivated: number;
    participations: number;
  };
  users: { citizens: number; operators: number; admins: number };
  categories: { total: number; active: number };
  reportsByCategory: { categoryId: number; categoryName: string; count: number }[];
  reportsByStatus: { status: ReportStatus; count: number }[];
  reportsLast7Days: { date: string; count: number }[];
  indicators: {
    id: number;
    name: string;
    unit: string | null;
    targetValue: number;
    currentValue: number;
    progressPercent: number;
    period: string | null;
    objectiveId: number;
    objectiveTitle: string;
  }[];
}

export interface CitizenStatistics {
  reportsSubmitted: number;
  reportsResolved: number;
  reportsPending: number;
  reportsInProgress: number;
  reportsRejected: number;
  validatedReports: number;
  campaignsJoined: number;
  notificationsUnread: number;
  contributions: { label: string; value: number }[];
}

/** Generic payload for list endpoints: data + meta. */
export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}
