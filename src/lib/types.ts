export type RestaurantSettings = {
  restaurantName: string;
  googleReviewUrl: string;
  demoMode: boolean;
  cooldownHours: number;
  qrToken: string;
  logoUrl: string | null;
  birthdayOfferEnabled: boolean;
  birthdayMessage: string;
};

export type CustomerRecord = {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phone: string;
  stamps: number;
  totalVisits: number;
  rewardsAvailable: number;
  rewardsRedeemed: number;
  hasLeftGoogleReview: boolean;
  lastScanAt: string | null;
  cardToken: string;
  pendingEleventhVisit: boolean;
  lastScanKey: string | null;
  walletEnrolled: boolean;
  walletApple: boolean;
  walletGoogle: boolean;
  birthdayNotifiedYear: number | null;
  createdAt: string;
};

export type WalletNotificationRecord = {
  id: string;
  customerId: string;
  offerId: string | null;
  kind: "offer" | "birthday" | "stamp";
  title: string;
  body: string;
  status: string;
  createdAt: string;
  readAt: string | null;
};

export type RewardRecord = {
  id: string;
  customerId: string;
  code: string;
  status: "available" | "redeemed";
  createdAt: string;
  redeemedAt: string | null;
};

export type OfferRecord = {
  id: string;
  title: string;
  description: string;
  benefitCode: string;
  expiresAt: string | null;
  messageTemplate: string;
  audienceType: string;
  audienceMinStamps: number | null;
  selectedCustomerIds: string[];
  imageUrl: string | null;
  createdAt: string;
};

export type StampResult = {
  customer: CustomerRecord;
  stamped: boolean;
  rewardUnlocked: boolean;
  pendingEleventhVisit: boolean;
  duplicate: boolean;
  cooldownActive: boolean;
  cooldownMessage?: string;
  nextScanAt?: string;
};
