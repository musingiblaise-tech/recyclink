import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PublicLayout, RequireAuth, ScrollToTop } from './components/Layout';
import { Spinner } from './components/ui';
const Home = lazy(() => import('./pages/Home'));
const Search = lazy(() => import('./pages/search/Search'));
const Marketplace = lazy(() => import('./pages/marketplace/Marketplace'));
const ListingDetail = lazy(() => import('./pages/marketplace/ListingDetail'));
const Sell = lazy(() => import('./pages/marketplace/Sell'));
const FashionHome = lazy(() => import('./pages/fashion/FashionHome'));
const Designers = lazy(() => import('./pages/fashion/Designers'));
const DesignerProfile = lazy(() => import('./pages/fashion/DesignerProfile'));
const Collections = lazy(() => import('./pages/fashion/Collections'));
const CollectionDetail = lazy(() => import('./pages/fashion/CollectionDetail'));
const AiWorkspace = lazy(() => import('./pages/ai/AiWorkspace'));
const TransformStudio = lazy(() => import('./pages/transform/TransformStudio'));
const TransformAcademy = lazy(() => import('./pages/transform/TransformAcademy'));
const TransformProject = lazy(() => import('./pages/transform/TransformProject'));
const Intelligence = lazy(() => import('./pages/intelligence/Intelligence'));
const Reels = lazy(() => import('./pages/reels/Reels'));
const ReelStudio = lazy(() => import('./pages/reels/ReelStudio'));
const ReelDetail = lazy(() => import('./pages/reels/ReelDetail'));
const CreatorProfile = lazy(() => import('./pages/CreatorProfile'));
const Global = lazy(() => import('./pages/global/Global'));
const BusinessDirectory = lazy(() => import('./pages/global/BusinessDirectory'));
const BusinessProfile = lazy(() => import('./pages/global/BusinessProfile'));
const Logistics = lazy(() => import('./pages/logistics/Logistics'));
const RequestDetail = lazy(() => import('./pages/logistics/RequestDetail'));
const Impact = lazy(() => import('./pages/impact/Impact'));
const ImpactCertificate = lazy(() => import('./pages/impact/ImpactCertificate'));
const BusinessLanding = lazy(() => import('./pages/business/BusinessLanding'));
const BusinessDashboard = lazy(() => import('./pages/business/BusinessDashboard'));
const About = lazy(() => import('./pages/misc/About'));
const HowItWorks = lazy(() => import('./pages/misc/HowItWorks'));
const Help = lazy(() => import('./pages/misc/Help'));
const Contact = lazy(() => import('./pages/misc/Contact'));
const Credits = lazy(() => import('./pages/misc/Credits'));
const Legal = lazy(() => import('./pages/misc/Legal'));
const NotFound = lazy(() => import('./pages/misc/NotFound'));
const SignIn = lazy(() => import('./pages/auth/SignIn'));
const Register = lazy(() => import('./pages/auth/Register'));
const Setup = lazy(() => import('./pages/auth/Setup'));
const Dashboard = lazy(() => import('./pages/account/Dashboard'));
const MyListings = lazy(() => import('./pages/account/MyListings'));
const Saved = lazy(() => import('./pages/account/Saved'));
const Settings = lazy(() => import('./pages/account/Settings'));
const Verify = lazy(() => import('./pages/auth/Verify'));
const Messages = lazy(() => import('./pages/account/Messages'));
const Notifications = lazy(() => import('./pages/account/Notifications'));
const Offers = lazy(() => import('./pages/account/Offers'));
const Transactions = lazy(() => import('./pages/account/Transactions'));
const TransactionDetail = lazy(() => import('./pages/account/TransactionDetail'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminListings = lazy(() => import('./pages/admin/AdminListings'));
const AdminVerifications = lazy(() => import('./pages/admin/AdminVerifications'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit'));
const AdminMail = lazy(() => import('./pages/admin/AdminMail'));
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'));
const AdminTransform = lazy(() => import('./pages/admin/AdminTransform'));

function RouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center text-muted" role="status" aria-live="polite">
      <Spinner size={20} />
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<Search />} />
          <Route path="marketplace" element={<Marketplace />} />
          <Route path="listings/:publicId" element={<ListingDetail />} />
          <Route path="sell" element={<RequireAuth><Sell /></RequireAuth>} />
          <Route path="fashion" element={<FashionHome />} />
          <Route path="designers" element={<Designers />} />
          <Route path="designers/:slug" element={<DesignerProfile />} />
          <Route path="collections" element={<Collections />} />
          <Route path="collections/:slug" element={<CollectionDetail />} />
          <Route path="ai" element={<AiWorkspace />} />
          <Route path="transform" element={<TransformStudio />} />
          <Route path="transform/academy" element={<TransformAcademy />} />
          <Route path="transform/project/:slug" element={<TransformProject />} />
          <Route path="intelligence" element={<Intelligence />} />
          <Route path="reels" element={<Reels />} />
          <Route path="reels/studio" element={<RequireAuth><ReelStudio /></RequireAuth>} />
          <Route path="reels/:publicId" element={<ReelDetail />} />
          <Route path="creators/:publicId" element={<CreatorProfile />} />
          <Route path="global" element={<Global />} />
          <Route path="businesses" element={<BusinessDirectory />} />
          <Route path="businesses/:slug" element={<BusinessProfile />} />
          <Route path="business" element={<BusinessLanding />} />
          <Route path="business/:id" element={<RequireAuth><BusinessDashboard /></RequireAuth>} />
          <Route path="business/:id/:tab" element={<RequireAuth><BusinessDashboard /></RequireAuth>} />
          <Route path="logistics" element={<Logistics />} />
          <Route path="logistics/requests/:publicId" element={<RequestDetail />} />
          <Route path="impact" element={<Impact />} />
          <Route path="impact/certificate/:publicId" element={<RequireAuth><ImpactCertificate /></RequireAuth>} />
          <Route path="about" element={<About />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="help" element={<Help />} />
          <Route path="contact" element={<Contact />} />
          <Route path="credits" element={<Credits />} />
          <Route path="legal/:doc" element={<Legal />} />
          <Route path="setup" element={<Setup />} />
          <Route path="signin" element={<SignIn />} />
          <Route path="register" element={<Register />} />
          <Route path="dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="account/listings" element={<RequireAuth><MyListings /></RequireAuth>} />
          <Route path="account/saved" element={<RequireAuth><Saved /></RequireAuth>} />
          <Route path="account/settings" element={<RequireAuth><Settings /></RequireAuth>} />
          <Route path="verify" element={<Verify />} />
          <Route path="account/business" element={<RequireAuth><Dashboard businessRedirect /></RequireAuth>} />
          <Route path="messages" element={<RequireAuth><Messages /></RequireAuth>} />
          <Route path="messages/:publicId" element={<RequireAuth><Messages /></RequireAuth>} />
          <Route path="notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          <Route path="offers" element={<RequireAuth><Offers /></RequireAuth>} />
          <Route path="transactions" element={<RequireAuth><Transactions /></RequireAuth>} />
          <Route path="transactions/:publicId" element={<RequireAuth><TransactionDetail /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="/admin" element={<RequireAuth admin><AdminLayout /></RequireAuth>}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="listings" element={<AdminListings />} />
          <Route path="verifications" element={<AdminVerifications />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="transform" element={<AdminTransform />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="mail" element={<AdminMail />} />
        </Route>
      </Routes>
      </Suspense>
    </>
  );
}
