import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AuthForm } from './pages/AuthForm';
import { Layout } from './components/ui';
import { CustomerForm, CustomerList } from './pages/Customers';
import { Board } from './pages/Board';
import { Home } from './pages/Home';
import { JobDetail, JobForm, JobList } from './pages/Jobs';
import { MyJobs } from './pages/MyJobs';
import { SiteForm, SiteList } from './pages/Sites';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<AuthForm mode="login" />} />
        <Route path="/register" element={<AuthForm mode="register" />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/board" element={<Board />} />
            <Route path="/my-jobs" element={<MyJobs />} />
            <Route path="/customers" element={<CustomerList />} />
            <Route path="/customers/new" element={<CustomerForm />} />
            <Route path="/customers/:id" element={<CustomerForm />} />
            <Route path="/sites" element={<SiteList />} />
            <Route path="/sites/new" element={<SiteForm />} />
            <Route path="/sites/:id" element={<SiteForm />} />
            <Route path="/jobs" element={<JobList />} />
            <Route path="/jobs/new" element={<JobForm />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/jobs/:id/edit" element={<JobForm />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
