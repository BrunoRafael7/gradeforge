import { useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useAuth } from "../auth";
import { Badge, Card, ErrorText, Muted, s, Segmented, Title, useFetch } from "../ui";
import { fmtDate } from "../theme";

const ST = { em_andamento: ["blue", "Em andamento"], encerrada: ["gray", "Encerrada"], nao_iniciada: ["orange", "Não iniciada"] };

export default function TurmasScreen({ navigation }) {
  const { user } = useAuth();
  const [status, setStatus] = useState("em_andamento");
  const { data, error, loading, reload } = useFetch(`competencias?status=${status}`, [status]);
  return (
    <View style={s.screen}>
      <View style={{ padding: 14, paddingBottom: 0 }}>
        <Segmented value={status} onChange={setStatus} options={[["em_andamento", "Em andamento"], ["encerrada", "Encerradas"], ["todas", "Todas"]]} />
      </View>
      <ErrorText error={error} />
      <FlatList data={data || []} keyExtractor={(c) => c.id} contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        ListEmptyComponent={!loading && <Muted style={{ textAlign: "center" }}>Nenhuma turma.</Muted>}
        renderItem={({ item: c }) => (
          <Card onPress={() => navigation.navigate("Turma", { id: c.id, nome: c.nome })}>
            <View style={s.between}><Title style={{ flex: 1 }}>{c.nome}</Title><Badge color={ST[c.status]?.[0]}>{ST[c.status]?.[1]}</Badge></View>
            <Text>{c.horario_texto}</Text>
            <Muted>{fmtDate(c.data_inicio)} – {fmtDate(c.data_fim)} · {user.role === "aluno" ? c.professores_info.map((p) => p.nome).join(", ") : `${c.total_alunos} alunos`}</Muted>
          </Card>
        )} />
    </View>
  );
}
