import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { api } from "../api";
import { Badge, Button, Card, ErrorText, Loading, Muted, RiskBadge, s, Segmented, Title, useFetch } from "../ui";
import { C, pct } from "../theme";

function Status() {
  const { data, error, loading } = useFetch("aluno/status");
  if (loading) return <Loading />;
  return (<>
    <ErrorText error={error} />
    {data?.map((c) => (
      <Card key={c.competencia_id} style={{ gap: 6 }}>
        <Title>{c.nome}</Title>
        <RiskBadge nivel={c.nivel} rotulo={c.rotulo} prob={c.probabilidade_reprovacao} />
        <View style={s.between}><Text>Probabilidade de reprovação</Text><Text style={[s.big, { color: c.nivel === "risco" ? C.red : c.nivel === "atencao" ? C.orange : C.green }]}>{pct(c.probabilidade_reprovacao)}</Text></View>
        <View style={s.between}><Text>Aproveitamento</Text><Text style={s.big}>{pct(c.aproveitamento)}</Text></View>
        <View style={s.between}><Text>Faltas (limite {c.frequencia.limite_faltas})</Text><Text style={s.big}>{c.frequencia.faltas}</Text></View>
        {c.fatores.map((f, i) => <Text key={i}>• {f}</Text>)}
      </Card>
    ))}
  </>);
}

function Dificuldades() {
  const { data, error, loading } = useFetch("aluno/dificuldades");
  const [dicas, setDicas] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (loading) return <Loading />;
  const gerar = async () => { setBusy(true); setErr(null); try { setDicas((await api("aluno/dicas-ia", { method: "POST", body: {} })).dicas); } catch (e) { setErr(e.message); } setBusy(false); };
  return (<>
    <ErrorText error={error || err} />
    {data?.mensagem && <Muted>{data.mensagem}</Muted>}
    <Card style={{ gap: 10 }}>
      <Title>Maiores dificuldades</Title>
      {!data?.dificuldades.length && <Muted>Nenhuma dificuldade relevante detectada.</Muted>}
      {data?.dificuldades.map((d) => (
        <View key={d.topico} style={{ gap: 4 }}>
          <View style={s.between}><Text style={{ fontWeight: "700", textTransform: "capitalize" }}>{d.topico}</Text><Badge color="orange">{pct(d.probabilidade)}</Badge></View>
          <Text>💡 {d.dica}</Text>
        </View>
      ))}
    </Card>
    <Card style={{ gap: 8 }}>
      <Title>Erros frequentes</Title>
      {data?.erros_frequentes.map((e) => <View key={e.tipo}><Badge color="red">{e.tipo} × {e.ocorrencias}</Badge><Text>{e.dica}</Text></View>)}
      {!data?.erros_frequentes.length && <Muted>Sem erros registrados.</Muted>}
    </Card>
    <Card style={{ gap: 8 }}>
      <Title>Dicas personalizadas</Title>
      <Button title={busy ? "Gerando..." : "Gerar dicas com IA"} icon="sparkles" disabled={busy} onPress={gerar} />
      {dicas?.map((d, i) => <Text key={i}>• {d}</Text>)}
    </Card>
  </>);
}

export default function DesempenhoScreen() {
  const [tab, setTab] = useState("status");
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Segmented value={tab} onChange={setTab} options={[["status", "Como estou indo"], ["dif", "Dificuldades e dicas"]]} />
      {tab === "status" ? <Status /> : <Dificuldades />}
    </ScrollView>
  );
}
