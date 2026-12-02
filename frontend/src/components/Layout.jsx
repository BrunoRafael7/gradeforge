import { BarChart3, BookOpen, Bot, CalendarCheck, ClipboardList, GraduationCap, Home, LogOut, Menu, ScanFace, Users } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth";
import { Avatar } from "./ui";

const MENUS = {
  professor: [["/", "Início", Home], ["/turmas", "Minhas turmas", BookOpen], ["/agenda", "Agenda", CalendarCheck]],
  aluno: [["/", "Início", Home], ["/disciplinas", "Disciplinas", BookOpen], ["/atividades", "Atividades", ClipboardList],
    ["/desempenho", "Desempenho", BarChart3], ["/assistente", "Assistente IA", Bot]],
  admin: [["/", "Início", Home], ["/competencias", "Competências", BookOpen], ["/alunos", "Alunos", GraduationCap],
    ["/professores", "Professores", Users], ["/admins", "Administradores", ScanFace]],
};
const ROLE = { professor: "Professor", aluno: "Aluno", admin: "Admin" };

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Menu"><Menu /></button>
        <div className="brand"><ScanFace size={30} /> EduVision</div>
        <div className="spacer" />
        <div className="user"><Avatar src={user.foto} name={user.nome} size="sm" /><span>{user.nome}</span></div>
        <div className="role-pill">{ROLE[user.role]}</div>
      </header>
      <div className="body">
        <nav className={`sidebar ${open ? "open" : ""}`} onClick={() => setOpen(false)}>
          {MENUS[user.role].map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === "/"}><Icon size={22} /> {label}</NavLink>
          ))}
          <div className="grow" />
          <button className="navlink logout" onClick={logout}><LogOut size={22} /> Sair</button>
        </nav>
        <main className="main"><Outlet /></main>
      </div>
    </div>
  );
}
