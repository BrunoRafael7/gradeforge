import { Empty, Loading, StatusBadge, useFetch } from "../../components/ui";

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export default function Agenda() {
  const { data, loading } = useFetch("competencias?status=em_andamento");
  if (loading) return <Loading />;
  return (
    <div className="card">
      <h2>Agenda semanal</h2>
      {!data.length && <Empty>Sem turmas em andamento.</Empty>}
      <table>
        <thead><tr><th>Dia</th><th>Competência</th><th>Horário</th><th>Sala</th><th>Status</th></tr></thead>
        <tbody>
          {DIAS.flatMap((dia, i) => data.filter((c) => c.dias_semana.includes(i)).map((c) => {
            const [h, m] = c.horario_inicio.split(":").map(Number);
            const fim = new Date(0, 0, 0, h, m + c.duracao_aula_horas * 60);
            return (
              <tr key={dia + c.id}><td>{dia}</td><td>{c.nome}</td>
                <td>{c.horario_inicio} – {fim.toTimeString().slice(0, 5)}</td><td>{c.sala}</td><td><StatusBadge status={c.status} /></td></tr>
            );
          }))}
        </tbody>
      </table>
    </div>
  );
}
