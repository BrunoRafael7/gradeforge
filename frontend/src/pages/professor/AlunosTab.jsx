import { Avatar, ErrorBox, Loading, pct, RiskBadge, useFetch } from "../../components/ui";

export default function AlunosTab({ compId }) {
  const { data, error, loading } = useFetch(`competencias/${compId}/alunos`);
  if (loading) return <Loading />;
  return (
    <div>
      <ErrorBox error={error} />
      <div className="alert info">A probabilidade de reprovação é estimada por uma rede neural (scikit-learn) a partir das notas, entregas, atrasos, faltas e do tempo restante da competência.</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Aluno</th><th>Matrícula</th><th>Aproveitamento</th><th>Faltas</th><th>Situação prevista</th><th>Fatores</th></tr></thead>
          <tbody>
            {data?.map((a) => (
              <tr key={a.id}>
                <td><div className="row"><Avatar src={a.foto} name={a.nome} size="xs" />{a.nome}</div></td>
                <td>{a.matricula}</td>
                <td>{pct(a.aproveitamento)}</td>
                <td><span className={a.frequencia.reprovado_por_falta ? "badge red" : ""}>{a.frequencia.faltas}/{a.frequencia.aulas_previstas} ({pct(a.frequencia.percentual_faltas)})</span></td>
                <td><RiskBadge nivel={a.nivel} rotulo={a.rotulo} prob={a.probabilidade_reprovacao} /></td>
                <td className="small muted">{a.fatores.join(" ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
