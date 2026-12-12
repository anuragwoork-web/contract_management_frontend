import { useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from '@/layouts/AppLayout'
import { EmptyState, PageLoader } from '@/components/ui'
import { ShieldAlert } from 'lucide-react'
import { useAuth, usePermission } from '@/store/auth'

import LoginPage from '@/pages/LoginPage'
import DashboardPage from '@/pages/DashboardPage'
import ProjectListPage from '@/pages/ProjectListPage'
import ProjectFormPage from '@/pages/ProjectFormPage'
import ProjectDetailPage from '@/pages/ProjectDetailPage'
import SearchPage from '@/pages/SearchPage'
import MailPage from '@/pages/MailPage'
import KnowledgeBasePage from '@/pages/KnowledgeBasePage'
import ProfilePage from '@/pages/ProfilePage'
import ContractorsPage from '@/pages/admin/ContractorsPage'
import UsersPage from '@/pages/admin/UsersPage'
import RolesPage from '@/pages/admin/RolesPage'
import SectorsPage from '@/pages/admin/SectorsPage'
import MailboxesPage from '@/pages/admin/MailboxesPage'
import TemplatesPage from '@/pages/admin/TemplatesPage'
import WhatsAppPage from '@/pages/admin/WhatsAppPage'

function Protected({ children, perms }: { children: JSX.Element; perms?: string[] }) {
  const { user, can } = usePermission()
  const location = useLocation()

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  if (perms && !can(...perms)) {
    return (
      <div className="card">
        <EmptyState
          icon={<ShieldAlert className="w-6 h-6" />}
          title="Access denied"
          description="Your role does not include permission for this screen. Ask an administrator if you need it."
          action={
            <Link to="/" className="btn-secondary">Back to dashboard</Link>
          }
        />
      </div>
    )
  }
  return children
}

export default function App() {
  const { booted, boot, user } = useAuth()

  useEffect(() => { boot() }, [boot])

  if (!booted) return <PageLoader label="Starting" />

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />

      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<DashboardPage />} />
        {/* Every signed-in user may edit their own details — no permission. */}
        <Route path="profile" element={<ProfilePage />} />

        <Route path="projects">
          <Route
            index
            element={<Protected perms={['project.view']}><ProjectListPage /></Protected>}
          />
          <Route
            path="new"
            element={<Protected perms={['project.create']}><ProjectFormPage /></Protected>}
          />
          <Route
            path=":id"
            element={<Protected perms={['project.view']}><ProjectDetailPage /></Protected>}
          />
          <Route
            path=":id/edit"
            element={<Protected perms={['project.update']}><ProjectFormPage /></Protected>}
          />
        </Route>

        <Route
          path="search"
          element={<Protected perms={['search.semantic']}><SearchPage /></Protected>}
        />
        <Route
          path="mail"
          element={<Protected perms={['mail.view']}><MailPage /></Protected>}
        />
        <Route
          path="knowledge"
          element={
            <Protected perms={['knowledge.view']}><KnowledgeBasePage /></Protected>
          }
        />

        <Route path="admin">
          <Route
            path="contractors"
            element={
              <Protected perms={['contractor.create', 'contractor.update']}>
                <ContractorsPage />
              </Protected>
            }
          />
          <Route
            path="users"
            element={<Protected perms={['user.view']}><UsersPage /></Protected>}
          />
          <Route
            path="roles"
            element={<Protected perms={['role.view']}><RolesPage /></Protected>}
          />
          <Route
            path="templates"
            element={
              <Protected perms={['template.manage']}><TemplatesPage /></Protected>
            }
          />
          <Route
            path="whatsapp"
            element={
              <Protected perms={['whatsapp.manage']}><WhatsAppPage /></Protected>
            }
          />
          <Route
            path="sectors"
            element={<Protected perms={['sector.manage']}><SectorsPage /></Protected>}
          />
          <Route
            path="mailboxes"
            element={
              <Protected perms={['mail_account.view']}><MailboxesPage /></Protected>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
