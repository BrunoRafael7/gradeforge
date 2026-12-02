import { useEffect, useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { Badge, Button, Card, ErrorText, Loading, Muted, s, Title, useFetch } from "../ui";
import { C, fmtDate } from "../theme";

function Resultado({ r }) {
  if (!r) return null;
  return (
    <Card style={{ gap: 6 }}>
      <Badge color={r.passed === r.total ? "green" : "orange"}>{r.passed} de {r.total} verificações passaram</Badge>
      {r.resultados?.map((t, i) => (
        <View key={i} style={[s.row, { alignItems: "flex-start" }]}>
          <Badge color={t.ok ? "green" : "red"}>{t.ok ? "OK" : t.erro || "Falhou"}</Badge>
          <View style={{ flex: 1 }}><Text>{t.nome}</Text>{!!t.mensagem && <Muted>{t.mensagem}</Muted>}</View>
        </View>
      ))}
    </Card>
  );
}

export default function AtividadeScreen({ route, navigation }) {
  const { id } = route.params;
  const { data: a, error, loading, reload } = useFetch(`atividades/${id}`);
  const [codigo, setCodigo] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { if (a) { setCodigo(a.minha_entrega?.codigo ?? a.codigo_base ?? ""); navigation.setOptions({ title: a.titulo }); } }, [a]); // eslint-disable-line
  if (loading && !a) return <Loading />;
  if (!a) return <ErrorText error={error} />;
  const fechado = a.fator_hoje === 0;
  const run = async (acao) => {
    setBusy(acao); setErr(null);
    try {
      if (acao === "testar") setRes(await api(`atividades/${id}/testar`, { method: "POST", body: { codigo } }));
      else {
        const r = await api(`atividades/${id}/entregar`, { method: "POST", body: { codigo } });
        setRes(r.entrega.resultado);
        Alert.alert("Entrega registrada", r.situacao === "atrasada" ? "Entrega com atraso: vale 70% da nota." : "Entrega no prazo!");
        reload();
      }
    } catch (e) { setErr(e.message); }
    setBusy(null);
  };
  const entregar = () => (a.fator_hoje < 1
    ? Alert.alert("Entrega atrasada", "Esta entrega valerá 70% da nota. Continuar?", [{ text: "Cancelar" }, { text: "Entregar", onPress: () => run("entregar") }])
    : run("entregar"));
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 6 }}>
        <Title>{a.titulo}</Title>
        <View style={s.row}><Badge>{a.linguagem}</Badge><Badge color="gray">{a.tipo === "implementar_funcao" ? "Implementar função" : "Escrever testes"}</Badge></View>
        <Muted>{a.competencia_nome} · vale {a.nota_maxima} · entrega {fmtDate(a.data_entrega)} · finalização {fmtDate(a.data_finalizacao)} (70%)</Muted>
        <Text style={{ lineHeight: 20, marginTop: 6 }}>{a.descricao}</Text>
        {a.minha_nota != null && <Badge color="blue">Sua nota: {a.minha_nota} de {a.nota_maxima}</Badge>}
      </Card>
      <TextInput multiline value={codigo} onChangeText={setCodigo} editable={!fechado} autoCapitalize="none" autoCorrect={false}
        style={{ backgroundColor: "#0f1630", color: "#e6ebff", fontFamily: "monospace", fontSize: 13, padding: 12, borderRadius: 8, minHeight: 260, textAlignVertical: "top" }} />
      <ErrorText error={err} />
      {fechado && <Text style={{ color: C.red }}>Prazo de finalização encerrado.</Text>}
      <View style={s.row}>
        <Button style={{ flex: 1 }} variant="outline" icon="flask" title={busy === "testar" ? "Rodando..." : "Rodar testes"} disabled={!!busy || fechado} onPress={() => run("testar")} />
        <Button style={{ flex: 1 }} icon="send" title={busy === "entregar" ? "Enviando..." : "Entregar"} disabled={!!busy || fechado} onPress={entregar} />
      </View>
      <Resultado r={res || a.minha_entrega?.resultado} />
    </ScrollView>
  );
}
