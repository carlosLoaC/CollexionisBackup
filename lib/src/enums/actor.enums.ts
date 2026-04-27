export enum ActorMembershipRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  EDITOR = 'EDITOR',
  OPERATOR = 'OPERATOR',
  VIEWER = 'VIEWER',
}

export enum ActorMembershipStatus {
  INVITED = 'INVITED',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REMOVED = 'REMOVED',
}

export enum OrganizationType {
  COMPANY = 'COMPANY',
  NONPROFIT = 'NONPROFIT',
  GOVERNMENT = 'GOVERNMENT',
  OTHER = 'OTHER',
}
