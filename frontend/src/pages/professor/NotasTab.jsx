import { useState } from "react";
import { api } from "../../api";
import { Avatar, Empty, ErrorBox, fmtDate, Loading, useFetch } from "../../components/ui";

const COR = { no_prazo: "", atrasada: "var(--orange)", sem_entrega: "var(--muted)", fora_do_prazo: "var(--red)" };

/** Tabela de notas: alunos nas linhas, cada atividade vira uma coluna com nota máxima. */
export default function NotasTab({ compId }) {
  const { data, error, loading, setData } = useFetch(`competencias/${compId}/notas`);
  const [saving, setSaving] = useState({});
  const [err, setErr] = useState(null);

  const salvar = async (aluno, atv, valor) => {
    const key = `${aluno.aluno_id}-${atv.id}`;
    const atual = aluno.notas[atv.id].nota;
    const nota = valor === "" ? null : Number(valor.replace(",", "."));
    if (nota === atual) return;
    setSaving((s) => ({ ...s, [key]: true })); setErr(null);
    try {
      const r = await api(`competencias/${compId}/notas`, { method: "PUT", body: { atividade_id: atv.id, aluno_id: aluno.aluno_id, nota } });
      setData((d) => ({ ...d, linhas: d.linhas.map((l) => {
        if (l.aluno_id !== aluno.aluno_id) return l;
        const notas = { ...l.notas, [atv.id]: { ...l.notas[atv.id], nota: r.nota, efetiva: r.nota_efetiva } };
        return { ...l, notas, total: Object.values(notas).reduce((s, n) => s + (n.efetiva || 0), 0) };
      }) }));
    } catch (e) { setErr(`${aluno.nome}: ${e.message}`); }
    setSaving((s) => ({ ...s, [key]: false }));
  };

  if (loading) return <Loading />;
  if (!data?.atividades.length) return <Empty>Crie atividades para lançar notas.</Empty>;
  return (
    <div>
      <ErrorBox error={error || err} />
      <p className="muted small">Digite a nota (0 até o máximo da atividade) e saia do campo para salvar. Entregas após a data de entrega
        e antes da finalização valem <b style={{ color: "var(--orange)" }}>70%</b> — a nota efetiva aparece abaixo do campo.</p>
      <div className="table-wrap">
        <table>
          <thead><tr>
            <th className="sticky-col">Aluno</th>
            {data.atividades.map((a) => <th key={a.id} style={{ minWidth: 120 }}>{a.titulo}<div className="small">máx. {a.nota_maxima} · {fmtDate(a.data_entrega)}</div></th>)}
            <th>Total<div className="small">máx. {data.total_maximo}</div></th>
          </tr></thead>
          <tbody>{data.linhas.map((l) => (
            <tr key={l.aluno_id}>
              <td className="sticky-col"><div className="row" style={{ flexWrap: "nowrap" }}><Avatar src={l.foto} name={l.nome} size="xs" />{l.nome}</div></td>
              {data.atividades.map((a) => {
                const n = l.notas[a.id];
                return (
                  <td key={a.id}>
                    <input className="grade-input" defaultValue={n.nota ?? ""} placeholder={n.sugerida != null ? String(n.sugerida) : "-"}
                      style={{ borderColor: COR[n.situacao] || undefined }} inputMode="decimal"
                      onBlur={(e) => salvar(l, a, e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && e.target.blur()} />
                    <div className="small muted">
                      {saving[`${l.aluno_id}-${a.id}`] ? "salvando..." : n.efetiva != null ? `efetiva ${n.efetiva}` : n.situacao === "sem_entrega" ? "não entregue" : ""}
                      {n.situacao === "atrasada" && " · 70%"}{n.testes && ` · testes ${n.testes}`}
                    </div>
                  </td>
                );
              })}
              <td><strong>{l.total.toFixed(1)}</strong></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
