from django.http import JsonResponse
from django.urls import path

from .views import admin, aluno, auth, ia, turma


def health(request):
    return JsonResponse({"ok": True})


urlpatterns = [
    path("health", health),
    # Autenticação
    path("auth/login", auth.login),
    path("auth/face", auth.face_verify),
    path("auth/mobile", auth.mobile_login),
    path("auth/refresh", auth.refresh),
    path("auth/logout", auth.logout),
    path("auth/logout-all", auth.logout_all),
    path("auth/me", auth.me),
    # Comum (professor/aluno/admin com isolamento)
    path("dashboard", turma.dashboard),
    path("competencias", turma.minhas_competencias),
    path("competencias/<str:cid>", turma.competencia_detalhe),
    path("competencias/<str:cid>/alunos", turma.competencia_alunos),
    path("competencias/<str:cid>/atividades", turma.atividades),
    path("competencias/<str:cid>/notas", turma.notas),
    path("competencias/<str:cid>/mensagens", turma.mensagens),
    path("competencias/<str:cid>/chamadas", turma.chamadas),
    path("atividades/<str:aid>", turma.atividade),
    path("atividades/<str:aid>/testar", turma.testar),
    path("atividades/<str:aid>/entregar", turma.entregar),
    path("atividades/<str:aid>/entregas", turma.entregas_atividade),
    path("atividades/<str:aid>/aplicar-sugeridas", turma.aplicar_sugeridas),
    path("mensagens/<str:mid>", turma.mensagem),
    path("chamadas/<str:chid>", turma.chamada),
    path("chamadas/<str:chid>/frame", turma.chamada_frame),
    path("chamadas/<str:chid>/finalizar", turma.chamada_finalizar),
    path("chamadas/<str:chid>/presencas", turma.chamada_presencas),
    # Aluno
    path("aluno/status", aluno.status),
    path("aluno/dificuldades", aluno.dificuldades),
    path("aluno/dicas-ia", aluno.dicas_ia),
    path("aluno/chat", aluno.chat),
    # IA do professor
    path("ia/status", ia.status),
    path("ia/gerar-atividade", ia.gerar_atividade),
    path("ia/gerar-testes", ia.gerar_testes),
    path("ia/melhorar-enunciado", ia.melhorar_enunciado),
    path("ia/validar", ia.validar),
    # Admin
    path("admin/stats", admin.stats),
    path("admin/usuarios", admin.usuarios),
    path("admin/usuarios/<str:uid>", admin.usuario),
    path("admin/competencias", admin.competencias),
    path("admin/competencias/<str:cid>", admin.competencia),
    path("admin/competencias/<str:cid>/alunos", admin.competencia_alunos),
    path("admin/competencias/<str:cid>/importar", admin.competencia_importar),
    path("admin/importar/exemplo", admin.importar_exemplo),
    path("admin/ml/retreinar", admin.retreinar),
]
