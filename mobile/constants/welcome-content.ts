import { WelcomeContent } from '@/components/welcome/welcome.types';
import { AchievementsWelcome } from '@/components/welcome/Achievements.welcome';
import { AnalyticsWelcome } from '@/components/welcome/Analytics.welcome';
import { AuditWelcome } from '@/components/welcome/Audit.welcome';
import { ClansWelcome } from '@/components/welcome/Clans.welcome';
import { CollectionsWelcome } from '@/components/welcome/Collections.welcome';
import { CommerceProfileWelcome } from '@/components/welcome/CommerceProfile.welcome';
import { CommunityInsightsWelcome } from '@/components/welcome/CommunityInsights.welcome';
import { CompanyProfileWelcome } from '@/components/welcome/CompanyProfile.welcome';
import { ConversationsWelcome } from '@/components/welcome/Conversations.welcome';
import { CustomersWelcome } from '@/components/welcome/Customers.welcome';
import { DashboardWelcome } from '@/components/welcome/Dashboard.welcome';
import { ExplorarWelcome } from '@/components/welcome/Explorar.welcome';
import { EmployeesWelcome } from '@/components/welcome/Employees.welcome';
import { HealthWelcome } from '@/components/welcome/Health.welcome';
import { HomeWelcome } from '@/components/welcome/Home.welcome';
import { ItemsWelcome } from '@/components/welcome/Items.welcome';
import { LicensesWelcome } from '@/components/welcome/Licenses.welcome';
import { MetricsWelcome } from '@/components/welcome/Metrics.welcome';
import { LibraryWelcome } from '@/components/welcome/Library.welcome';
import { CollectionItemsWelcome } from '@/components/welcome/CollectionItems.welcome';
import { MyShowcaseWelcome } from '@/components/welcome/MyShowcase.welcome';
import { NotificationsWelcome } from '@/components/welcome/Notifications.welcome';
import { OffersWelcome } from '@/components/welcome/Offers.welcome';
import { OrdersWelcome } from '@/components/welcome/Orders.welcome';
import { OrgProfileWelcome } from '@/components/welcome/OrgProfile.welcome';
import { OrgSettingsWelcome } from '@/components/welcome/OrgSettings.welcome';
import { PermissionsWelcome } from '@/components/welcome/Permissions.welcome';
import { PreferencesWelcome } from '@/components/welcome/Preferences.welcome';
import { ProductsWelcome } from '@/components/welcome/Products.welcome';
import { ProfileWelcome } from '@/components/welcome/Profile.welcome';
import { PromotionsWelcome } from '@/components/welcome/Promotions.welcome';
import { PublicShowcaseWelcome } from '@/components/welcome/PublicShowcase.welcome';
import { ReleasesWelcome } from '@/components/welcome/Releases.welcome';
import { ReportsWelcome } from '@/components/welcome/Reports.welcome';
import { ReputationWelcome } from '@/components/welcome/Reputation.welcome';
import { RolesWelcome } from '@/components/welcome/Roles.welcome';
import { SearchWelcome } from '@/components/welcome/Search.welcome';
import { SettingsWelcome } from '@/components/welcome/Settings.welcome';
import { SuggestWelcome } from '@/components/welcome/Suggest.welcome';
import { TradesWelcome } from '@/components/welcome/Trades.welcome';
import { TransactionsWelcome } from '@/components/welcome/Transactions.welcome';
import { TransfersWelcome } from '@/components/welcome/Transfers.welcome';
import { UsersWelcome } from '@/components/welcome/Users.welcome';
import { ValidationsWelcome } from '@/components/welcome/Validations.welcome';
import { VariantsWelcome } from '@/components/welcome/Variants.welcome';
import { VotationsWelcome } from '@/components/welcome/Votations.welcome';
import { WikiWelcome } from '@/components/welcome/Wiki.welcome';
import { WishlistWelcome } from '@/components/welcome/Wishlist.welcome';

const REGISTRY: Record<string, WelcomeContent> = {
  Home: HomeWelcome,
  Search: SearchWelcome,
  Notifications: NotificationsWelcome,
  Suggest: SuggestWelcome,
  Wiki: WikiWelcome,
  Votations: VotationsWelcome,
  Wishlist: WishlistWelcome,
  Library: LibraryWelcome,
  CollectionItems: CollectionItemsWelcome,
  MyShowcase: MyShowcaseWelcome,
  PublicShowcase: PublicShowcaseWelcome,
  Preferences: PreferencesWelcome,
  Settings: SettingsWelcome,
  Profile: ProfileWelcome,
  Clans: ClansWelcome,
  Transactions: TransactionsWelcome,
  Offers: OffersWelcome,
  Dashboard: DashboardWelcome,
  Explorar: ExplorarWelcome,
  Items: ItemsWelcome,
  Reputation: ReputationWelcome,
  Trades: TradesWelcome,
  CommerceProfile: CommerceProfileWelcome,
  Products: ProductsWelcome,
  Orders: OrdersWelcome,
  Analytics: AnalyticsWelcome,
  Customers: CustomersWelcome,
  Promotions: PromotionsWelcome,
  CompanyProfile: CompanyProfileWelcome,
  Conversations: ConversationsWelcome,
  Employees: EmployeesWelcome,
  Licenses: LicensesWelcome,
  Metrics: MetricsWelcome,
  CommunityInsights: CommunityInsightsWelcome,
  Releases: ReleasesWelcome,
  Reports: ReportsWelcome,
  Validations: ValidationsWelcome,
  Variants: VariantsWelcome,
  Users: UsersWelcome,
  Collections: CollectionsWelcome,
  Achievements: AchievementsWelcome,
  Audit: AuditWelcome,
  Roles: RolesWelcome,
  Permissions: PermissionsWelcome,
  Health: HealthWelcome,
  OrgProfile: OrgProfileWelcome,
  OrgSettings: OrgSettingsWelcome,
  Transfers: TransfersWelcome,
};

const FALLBACK = HomeWelcome;

export function normalizeWelcomeTab(raw?: string | null): string {
  const fromProp = String(raw || '').trim();
  if (!fromProp) return '';
  if (fromProp.startsWith('menu.items.')) return fromProp.slice('menu.items.'.length);
  return fromProp.replace(/[^A-Za-z0-9_]/g, '');
}

function resolveText(value: string, t: (key: string) => string): string {
  if (!value || typeof value !== 'string') return '';
  if (value.startsWith('welcome.')) {
    return t(value);
  }
  return value;
}

export function resolveWelcomeContent(tab: string, t: (key: string) => string): WelcomeContent {
  const tabKey = normalizeWelcomeTab(tab);
  const rawContent = REGISTRY[tabKey] || FALLBACK;

  return {
    ...rawContent,
    title: resolveText(rawContent.title, t),
    mission: resolveText(rawContent.mission, t),
    explanation: resolveText(rawContent.explanation, t),
    actions: rawContent.actions.map((item) => resolveText(item, t)) as [string, string, string],
    focusLabel: resolveText(rawContent.focusLabel, t),
  };
}
