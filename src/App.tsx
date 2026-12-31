import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { FinanceProvider, useFinanceStore } from '@/stores/financeStore'
import { AuthProvider, useAuth } from '@/hooks/use-auth'
import { ThemeProvider } from '@/components/ThemeProvider'
import Index from './pages/Index'
import Transactions from './pages/Transactions'
import Users from './pages/Users'
import Glossary from './pages/Glossary'
import DataAudit from './pages/DataAudit'
import NotFound from './pages/NotFound'
import Login from './pages/Login'
import Register from './pages/Register'
import PendingApproval from './pages/PendingApproval'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Layout from './components/Layout'
import Profile from './pages/Profile'
import Documents from './pages/Documents'
import BlockedAccess from './pages/BlockedAccess'
import Demo from './pages/Demo'
import TermsOfUse from './pages/TermsOfUse'
import PrivacyPolicy from './pages/PrivacyPolicy'

const ProtectedRoute = ({
  children,
  allowedRoles,
  requireActive = true,
  requireManageUsers = false,
  requireStrategic = false,
  allowColaborador = true,
}: {
  children: React.ReactNode
  allowedRoles?: string[]
  requireActive?: boolean
  requireManageUsers?: boolean
  requireStrategic?: boolean
  allowColaborador?: boolean
}) => {
  const {
    user,
    profile,
    loading,
    isMaster,
    isColaborador,
    canManageUsers: userCanManage,
    canViewStrategic,
  } = useAuth()
  const { isDemoMode } = useFinanceStore()

  // Se estiver em modo demo, permite visualizar rotas internas sem login nem checagens de perfil restrito
  if (isDemoMode) {
    return <>{children}</>
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">Carregando...</div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (requireActive && !profile) {
    return <Navigate to="/pendente" replace />
  }

  // 2. Check if the user's status is 'Bloqueado'
  if (requireActive) {
    if (profile?.status === 'Bloqueado') {
      return <Navigate to="/bloqueado" replace />
    }

    if (profile?.plan_end_date) {
      const endDate = new Date(profile.plan_end_date)
      if (new Date() > endDate) {
        return <Navigate to="/bloqueado" replace />
      }
    }

    if (profile?.status === 'Pendente') {
      return <Navigate to="/pendente" replace />
    }
  }

  // Se rota requer gestão de usuários (Master ou Proprietário)
  if (requireManageUsers && !userCanManage) {
    return <Navigate to="/transacoes" replace />
  }

  // Se rota requer visão estratégica/DRE/auditoria
  if (requireStrategic && !canViewStrategic) {
    return <Navigate to="/transacoes" replace />
  }

  // Se a rota não permite colaborador (ex: dashboard geral completo ou auditoria)
  if (!allowColaborador && isColaborador) {
    return <Navigate to="/transacoes" replace />
  }

  if (allowedRoles) {
    if (!profile) return <Navigate to="/" replace />
    // Master sempre tem acesso irrestrito
    if (!isMaster && !allowedRoles.includes(profile.role)) {
      return <Navigate to="/" replace />
    }
  }

  return <>{children}</>
}

const App = () => (
  <ThemeProvider defaultTheme="light" storageKey="app-theme">
    <BrowserRouter>
      <AuthProvider>
        <FinanceProvider>
          <TooltipProvider delayDuration={100}>
            <Toaster />
            <Sonner />
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/login" element={<Login />} />
              <Route path="/cadastro" element={<Register />} />
              <Route path="/termos-de-uso" element={<TermsOfUse />} />
              <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
              <Route path="/esqueci-a-senha" element={<ForgotPassword />} />
              <Route path="/nova-senha" element={<ResetPassword />} />
              <Route path="/pendente" element={<PendingApproval />} />
              <Route path="/demo" element={<Demo />} />
              <Route
                path="/bloqueado"
                element={
                  <ProtectedRoute requireActive={false}>
                    <BlockedAccess />
                  </ProtectedRoute>
                }
              />
              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<Index />} />
                <Route path="/transacoes" element={<Transactions />} />
                <Route path="/glossario" element={<Glossary />} />
                <Route path="/perfil" element={<Profile />} />
                <Route path="/documentos" element={<Documents />} />
                <Route path="/configuracoes" element={<Navigate to="/usuarios" replace />} />
                <Route
                  path="/auditoria-dados"
                  element={
                    <ProtectedRoute requireManageUsers>
                      <DataAudit />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/usuarios"
                  element={
                    <ProtectedRoute requireManageUsers>
                      <Users />
                    </ProtectedRoute>
                  }
                />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </TooltipProvider>
        </FinanceProvider>
      </AuthProvider>
    </BrowserRouter>
  </ThemeProvider>
)

export default App
