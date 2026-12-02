import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useAuth } from "../auth";
import { Badge, Card, ErrorText, Loading, Muted, RiskBadge, s, Title, useFetch } from "../ui";
import { C, fmtDate } from "../theme";

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const { data: d, error, loading, reload } = useFetch("dashboard");
  if (loading && !d) return <Loading />;
  const prof = user.role !== "aluno";
  const h = new Date().getHours();
  const acoes = prof
    ? [["Fazer chamada", "scan", () => navigation.navigate("Turmas")], ["Minhas turmas", "book", () => navigation.navigate("Turmas")]]
    : [["Perguntar à IA", "chatbubbles", () => navigation.navigate("Assistente")], ["Meu desempenho", "bar-chart", () => navigation.navigate("Desempenho")]];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}>
      <ErrorText error={error} />
      {d && (<>
        <Card style={{ alignItems: "center" }}>
          <Title>{h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}, {d.nome.split(" ")[0]}!</Title>
          {d.foto ? <Image source={{ uri: d.foto }} style={{ width: 64, height: 64, borderRadius: 32 }} />
            : <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.blueSoft }} />}
          <View style={{ alignSelf: "stretch", marginTop: 14, gap: 8 }}>
            <Text style={{ fontWeight: "700" }}>Sua agenda de hoje:</Text>
            {!d.agenda_hoje.length && <Muted>Nenhuma aula hoje.</Muted>}
            {d.agenda_hoje.map((a) => (
              <Pressable key={a.competencia_id} style={s.between}
                onPress={() => navigation.navigate(prof ? "Chamada" : "Turma", prof ? { compId: a.competencia_id, nome: a.nome } : { id: a.competencia_id, nome: a.nome })}>
                <View style={{ flex: 1 }}><Text>{a.nome}</Text><Muted>{a.inicio} - {a.fim}</Muted></View>
                <Badge>{a.sala}</Badge>
              </Pressable>
            ))}
          </View>
        </Card>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {acoes.map(([l, icon, fn]) => (
            <Card key={l} onPress={fn} style={{ flex: 1, alignItems: "center", gap: 8 }}>
              <Ionicons name={icon} size={28} color={C.blue} /><Text style={{ fontWeight: "700" }}>{l}</Text>
            </Card>
          ))}
        </View>
        {!prof && (
          <Card>
            <Title>Atividades a entregar</Title>
            {!d.atividades_pendentes.length && <Muted>Tudo em dia!</Muted>}
            {d.atividades_pendentes.map((a) => (
              <Pressable key={a.id} onPress={() => navigation.navigate("Atividade", { id: a.id })} style={[s.between, { paddingVertical: 8 }]}>
                <View style={{ flex: 1 }}><Text style={{ fontWeight: "600" }}>{a.titulo}</Text><Muted>{a.competencia}</Muted></View>
                <Badge color={a.atrasada ? "orange" : "blue"}>{a.atrasada ? "70% até " + fmtDate(a.data_finalizacao) : "até " + fmtDate(a.data_entrega)}</Badge>
              </Pressable>
            ))}
            {d.status_competencias.map((c) => (
              <View key={c.competencia_id} style={[s.between, { marginTop: 10 }]}><Text style={{ flex: 1 }}>{c.nome}</Text>
                <RiskBadge nivel={c.nivel} rotulo={c.rotulo} prob={c.probabilidade_reprovacao} /></View>
            ))}
          </Card>
        )}
        <Card>
          <Title>Indicadores</Title>
          {(prof ? [["Turmas em andamento", d.competencias_ativas], ["Entregas sem nota", d.entregas_sem_nota], ["Chamadas na semana", d.chamadas_semana]]
            : [["Disciplinas em andamento", d.competencias_ativas], ["Atividades pendentes", d.atividades_pendentes.length], ["Entregas realizadas", d.entregas_total]])
            .map(([l, v]) => <View key={l} style={s.between}><Text>{l}</Text><Text style={s.big}>{v}</Text></View>)}
        </Card>
      </>)}
    </ScrollView>
  );
}
