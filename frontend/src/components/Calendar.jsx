import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useFetch } from "./ui";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export default function Calendar() {
  const hoje = new Date();
  const [ref, setRef] = useState({ ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 });
  const { data } = useFetch(`dashboard?ano=${ref.ano}&mes=${ref.mes}`);
  const aulas = new Set(data?.dias_aula_mes || []);
  const cells = useMemo(() => {
    const first = new Date(ref.ano, ref.mes - 1, 1);
    const offset = (first.getDay() + 6) % 7; // segunda = 0
    const days = new Date(ref.ano, ref.mes, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  }, [ref]);
  const move = (d) => setRef(({ ano, mes }) => {
    const m = mes + d;
    return m < 1 ? { ano: ano - 1, mes: 12 } : m > 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: m };
  });
  const iso = (d) => `${ref.ano}-${String(ref.mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const isToday = (d) => d === hoje.getDate() && ref.mes === hoje.getMonth() + 1 && ref.ano === hoje.getFullYear();
  return (
    <div className="card">
      <h3>Calendário</h3>
      <div className="cal-head"><span>{MESES[ref.mes - 1]} {ref.ano}</span><CalendarDays size={18} /></div>
      <div className="cal">
        {["S", "T", "Q", "Q", "S", "S", "D"].map((d, i) => <div key={i} className="dow">{d}</div>)}
        {cells.map((d, i) => (
          <div key={i}>{d && <div className={`day ${isToday(d) ? "today" : aulas.has(iso(d)) ? "aula" : ""}`} title={aulas.has(iso(d)) ? "Dia de aula" : ""}>{d}</div>}</div>
        ))}
      </div>
      <div className="cal-nav">
        <button onClick={() => move(-1)} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <span className="small muted"><span className="dot" style={{ border: "1px solid var(--blue)" }} />dia de aula</span>
        <button onClick={() => move(1)} aria-label="Próximo mês"><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}
