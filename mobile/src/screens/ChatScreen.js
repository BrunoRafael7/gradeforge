import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { Button, ErrorText, s, useFetch } from "../ui";
import { C } from "../theme";

const SUGESTOES = ["Qual a sala da minha disciplina de hoje?", "Qual a minha nota na última avaliação?", "Onde está o professor Bruno neste momento?"];

export default function ChatScreen() {
  const { data, setData } = useFetch("aluno/chat");
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const list = useRef(null);
  const enviar = async (pergunta) => {
    if (!pergunta.trim() || busy) return;
    setTexto(""); setErr(null); setBusy(true);
    setData((d) => [...(d || []), { papel: "aluno", texto: pergunta }]);
    try { const r = await api("aluno/chat", { method: "POST", body: { pergunta } }); setData((d) => [...d, { papel: "ia", texto: r.resposta }]); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <FlatList ref={list} data={[...(data || []), ...(busy ? [{ papel: "ia", texto: "pensando..." }] : [])]} keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ padding: 14, gap: 10 }} onContentSizeChange={() => list.current?.scrollToEnd()}
        ListEmptyComponent={<View style={{ gap: 8 }}>{SUGESTOES.map((q) => (
          <Pressable key={q} onPress={() => enviar(q)} style={{ borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: 16, padding: 10 }}><Text>{q}</Text></Pressable>))}</View>}
        renderItem={({ item }) => (
          <View style={{ alignSelf: item.papel === "aluno" ? "flex-end" : "flex-start", maxWidth: "82%", padding: 12, borderRadius: 14,
            backgroundColor: item.papel === "aluno" ? C.blue : "#e9ecf5" }}>
            <Text style={{ color: item.papel === "aluno" ? "#fff" : C.text, lineHeight: 20 }}>{item.texto}</Text>
          </View>
        )} />
      <ErrorText error={err} />
      <View style={[s.row, { padding: 10, borderTopWidth: 1, borderColor: C.border, backgroundColor: "#fff" }]}>
        <TextInput style={[s.input, { flex: 1 }]} value={texto} onChangeText={setTexto} placeholder="Pergunte algo sobre a universidade..." maxLength={1000} />
        <Button title="" icon="send" onPress={() => enviar(texto)} disabled={busy || !texto.trim()} />
      </View>
    </KeyboardAvoidingView>
  );
}
