import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import Messages from "../components/Messages";
import { Badge, Button, Card, ErrorText, Loading, Muted, RiskBadge, s, Segmented, Title, useFetch } from "../ui";
import { C, fmtDate, pct } from "../theme";

function Atividades({ compId, navigation, aluno }) {
  const { data, loading } = useFetch(`competencias/${compId}/atividades`);
  if (loading) return <Loading />;
  if (!data.length) return <Muted style={{ textAlign: "center" }}>Nenhuma atividade.</Muted>;
  return data.map((a) => (
    <Card key={a.id} onPress={aluno ? () => navigation.navigate("Atividade", { id: a.id }) : undefined} style={{ gap: 4 }}>
      <View style={s.between}><Text style={{ fontWeight: "700", flex: 1 }}>{a.titulo}</Text><Badge>{a.linguagem}</Badge></View>
      <Muted>Entrega {fmtDate(a.data_entrega)} · Finalização {fmtDate(a.data_finalizacao)} (70%) · vale {a.nota_maxima}</Muted>
      {aluno ? (a.minha_entrega ? <Badge color="green">Entregue{a.minha_nota != null ? ` · nota ${a.minha_nota}` : ""}</Badge> : <Badge color="gray">Pendente</Badge>)
        : <Muted>{a.entregas_count} entregas</Muted>}
    </Card>
  ));
}

function Notas({ compId }) {
  const { data, loading, reload } = useFetch(`competencias/${compId}/notas`);
  const [err, setErr] = useState(null);
  if (loading && !data) return <Loading />;
  if (!data.atividades.length) return <Muted>Crie atividades na versão web para lançar notas.</Muted>;
  const salvar = async (aluno_id, atividade_id, v) => {
    try { setErr(null); await api(`competencias/${compId}/notas`, { method: "PUT", body: { aluno_id, atividade_id, nota: v === "" ? null : Number(v.replace(",", ".")) } }); reload(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <View>
      <ErrorText error={err} />
      <ScrollView horizontal>
        <View>
          <View style={[s.row, { paddingVertical: 8 }]}>
            <Text style={{ width: 150, fontWeight: "700" }}>Aluno</Text>
            {data.atividades.map((a) => <Text key={a.id} style={{ width: 90, fontSize: 12, fontWeight: "700" }}>{a.titulo}{"\n"}máx {a.nota_maxima}</Text>)}
            <Text style={{ width: 60, fontWeight: "700" }}>Total</Text>
          </View>
          {data.linhas.map((l) => (
            <View key={l.aluno_id} style={[s.row, { borderTopWidth: 1, borderColor: C.border, paddingVertical: 6 }]}>
              <Text style={{ width: 150 }} numberOfLines={1}>{l.nome}</Text>
              {data.atividades.map((a) => {
                const n = l.notas[a.id];
                return (
                  <View key={a.id} style={{ width: 90 }}>
                    <TextInput style={[s.input, { padding: 6, width: 70, borderColor: n.situacao === "atrasada" ? C.orange : C.border }]} keyboardType="decimal-pad"
                      defaultValue={n.nota != null ? String(n.nota) : ""} placeholder={n.sugerida != null ? String(n.sugerida) : "-"}
                      onEndEditing={(e) => salvar(l.aluno_id, a.id, e.nativeEvent.text.trim())} />
                    {n.situacao === "atrasada" && <Text style={{ fontSize: 10, color: C.orange }}>70%</Text>}
                  </View>
                );
              })}
              <Text style={{ width: 60, fontWeight: "700" }}>{l.total.toFixed(1)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function Alunos({ compId }) {
  const { data, loading } = useFetch(`competencias/${compId}/alunos`);
  if (loading) return <Loading />;
  return data.map((a) => (
    <Card key={a.id} style={{ gap: 4 }}>
      <View style={s.between}><Text style={{ fontWeight: "700", flex: 1 }}>{a.nome}</Text><RiskBadge nivel={a.nivel} rotulo={a.rotulo} prob={a.probabilidade_reprovacao} /></View>
      <Muted>Aproveitamento {pct(a.aproveitamento)} · Faltas {a.frequencia.faltas}/{a.frequencia.aulas_previstas}</Muted>
    </Card>
  ));
}

function Frequencia({ freq }) {
  return (
    <Card style={{ gap: 6 }}>
      <View style={s.between}><Text>Presenças</Text><Text style={s.big}>{freq.presencas}</Text></View>
      <View style={s.between}><Text>Faltas</Text><Text style={[s.big, freq.reprovado_por_falta && { color: C.red }]}>{freq.faltas}</Text></View>
      <Muted>Limite: {freq.limite_faltas} faltas (25% de {freq.aulas_previstas} aulas previstas)</Muted>
      {freq.reprovado_por_falta && <Badge color="red">Reprovado por falta</Badge>}
    </Card>
  );
}

export default function TurmaScreen({ route, navigation }) {
  const { id } = route.params;
  const { user } = useAuth();
  const aluno = user.role === "aluno";
  const [tab, setTab] = useState(aluno ? "atividades" : "tarefas");
  const { data: c, error, loading } = useFetch(`competencias/${id}`);
  if (loading) return <Loading />;
  const tabs = aluno ? [["atividades", "Atividades"], ["mensagens", "Mensagens"], ["frequencia", "Frequência"]]
    : [["tarefas", "Tarefas"], ["mensagens", "Mensagens"], ["notas", "Notas"], ["alunos", "Alunos"]];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <ErrorText error={error} />
      {c && (<>
        <Card style={{ gap: 4 }}>
          <Title>{c.nome}</Title>
          <Muted>{c.resumo}</Muted>
          <Text style={{ marginTop: 6 }}>{c.horario_texto}</Text>
          <Muted>{fmtDate(c.data_inicio)} – {fmtDate(c.data_fim)} · {c.carga_horaria_semanal}h semanais</Muted>
          {!aluno && <Button style={{ marginTop: 10 }} title="Fazer chamada automática" icon="scan" onPress={() => navigation.navigate("Chamada", { compId: id, nome: c.nome })} />}
        </Card>
        <Segmented value={tab} onChange={setTab} options={tabs} />
        {(tab === "atividades" || tab === "tarefas") && <Atividades compId={id} navigation={navigation} aluno={aluno} />}
        {tab === "mensagens" && <Messages compId={id} />}
        {tab === "notas" && <Notas compId={id} />}
        {tab === "alunos" && <Alunos compId={id} />}
        {tab === "frequencia" && <Frequencia freq={c.minha_frequencia} />}
      </>)}
    </ScrollView>
  );
}
