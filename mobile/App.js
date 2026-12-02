import { Ionicons } from "@expo/vector-icons";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Pressable } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { api, logout, restore, setLogoutHandler } from "./src/api";
import { AuthCtx, useAuth } from "./src/auth";
import { Loading } from "./src/ui";
import { C } from "./src/theme";
import LoginScreen from "./src/screens/LoginScreen";
import HomeScreen from "./src/screens/HomeScreen";
import TurmasScreen from "./src/screens/TurmasScreen";
import TurmaScreen from "./src/screens/TurmaScreen";
import AtividadeScreen from "./src/screens/AtividadeScreen";
import ChamadaScreen from "./src/screens/ChamadaScreen";
import DesempenhoScreen from "./src/screens/DesempenhoScreen";
import ChatScreen from "./src/screens/ChatScreen";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const header = { headerStyle: { backgroundColor: C.blue }, headerTintColor: "#fff", headerTitleStyle: { fontWeight: "700" } };

function Tabs() {
  const { user, signOut } = useAuth();
  const aluno = user.role === "aluno";
  const icons = { Inicio: "home", Turmas: "book", Desempenho: "bar-chart", Assistente: "chatbubbles" };
  return (
    <Tab.Navigator screenOptions={({ route }) => ({
      ...header, tabBarActiveTintColor: C.blue,
      tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} size={size} color={color} />,
      headerRight: () => <Pressable onPress={signOut} style={{ marginRight: 14 }}><Ionicons name="log-out-outline" size={24} color="#fff" /></Pressable>,
    })}>
      <Tab.Screen name="Inicio" component={HomeScreen} options={{ title: "EduVision", tabBarLabel: "Início" }} />
      <Tab.Screen name="Turmas" component={TurmasScreen} options={{ title: aluno ? "Disciplinas" : "Minhas turmas" }} />
      {aluno && <Tab.Screen name="Desempenho" component={DesempenhoScreen} />}
      {aluno && <Tab.Screen name="Assistente" component={ChatScreen} options={{ title: "Assistente IA" }} />}
    </Tab.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLogoutHandler(() => setUser(null));
    (async () => {
      try { if (await restore()) setUser(await api("auth/me")); } catch { /* sem sessão */ }
      setLoading(false);
    })();
  }, []);
  const signOut = async () => { await logout(); setUser(null); };
  if (loading) return <Loading />;
  return (
    <SafeAreaProvider>
      <AuthCtx.Provider value={{ user, setUser, signOut }}>
        <NavigationContainer>
          <StatusBar style="light" />
          <Stack.Navigator screenOptions={header}>
            {!user ? <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} /> : (<>
              <Stack.Screen name="Main" component={Tabs} options={{ headerShown: false }} />
              <Stack.Screen name="Turma" component={TurmaScreen} options={({ route }) => ({ title: route.params?.nome || "Turma" })} />
              <Stack.Screen name="Atividade" component={AtividadeScreen} />
              <Stack.Screen name="Chamada" component={ChamadaScreen} options={{ title: "Chamada automática" }} />
            </>)}
          </Stack.Navigator>
        </NavigationContainer>
      </AuthCtx.Provider>
    </SafeAreaProvider>
  );
}
