import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ProfTurmas from "./pages/professor/Turmas";
import ProfTurma from "./pages/professor/Turma";
import ProfAgenda from "./pages/professor/Agenda";
import AlunoDisciplinas from "./pages/aluno/Disciplinas";
import AlunoDisciplina from "./pages/aluno/Disciplina";
import AlunoAtividades from "./pages/aluno/Atividades";
import AlunoAtividade from "./pages/aluno/Atividade";
import AlunoDesempenho from "./pages/aluno/Desempenho";
import AlunoChat from "./pages/aluno/Chat";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminCompetencias from "./pages/admin/Competencias";
import AdminCompetencia from "./pages/admin/Competencia";
import AdminUsuarios from "./pages/admin/Usuarios";

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        {user.role === "professor" && (<>
          <Route index element={<Dashboard />} />
          <Route path="turmas" element={<ProfTurmas />} />
          <Route path="turmas/:id" element={<ProfTurma />} />
          <Route path="agenda" element={<ProfAgenda />} />
        </>)}
        {user.role === "aluno" && (<>
          <Route index element={<Dashboard />} />
          <Route path="disciplinas" element={<AlunoDisciplinas />} />
          <Route path="disciplinas/:id" element={<AlunoDisciplina />} />
          <Route path="atividades" element={<AlunoAtividades />} />
          <Route path="atividades/:id" element={<AlunoAtividade />} />
          <Route path="desempenho" element={<AlunoDesempenho />} />
          <Route path="assistente" element={<AlunoChat />} />
        </>)}
        {user.role === "admin" && (<>
          <Route index element={<AdminDashboard />} />
          <Route path="competencias" element={<AdminCompetencias />} />
          <Route path="competencias/:id" element={<AdminCompetencia />} />
          <Route path="turmas/:id" element={<ProfTurma />} />
          <Route path="alunos" element={<AdminUsuarios role="aluno" />} />
          <Route path="professores" element={<AdminUsuarios role="professor" />} />
          <Route path="admins" element={<AdminUsuarios role="admin" />} />
        </>)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
