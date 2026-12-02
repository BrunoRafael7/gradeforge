import { useNavigate } from "react-router-dom";
import { Empty, fmtDate, Loading, useFetch } from "../../components/ui";

export default function Atividades() {
  const { data, loading } = useFetch("dashboard");
  const nav = useNavigate();
  if (loading) return <Loading />;
  const pend = data.atividades_pendentes;
  return (
    <div className="card">
      <h2>Atividades a entregar</h2>
      {!pend.length ? <Empty>Nenhuma atividade pendente. Bom trabalho!</Empty> : (
        <table>
          <thead><tr><th>Atividade</th><th>Disciplina</th><th>Entrega (100%)</th><th>Finalização (70%)</th><th>Vale</th><th /></tr></thead>
          <tbody>{pend.map((a) => (
            <tr key={a.id}><td><strong>{a.titulo}</strong></td><td>{a.competencia}</td>
              <td>{fmtDate(a.data_entrega)} {a.atrasada && <span className="badge orange">prazo vencido</span>}</td>
              <td>{fmtDate(a.data_finalizacao)}</td><td>{a.nota_maxima}</td>
              <td><button className="btn xs" onClick={() => nav(`/atividades/${a.id}`)}>Resolver</button></td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
