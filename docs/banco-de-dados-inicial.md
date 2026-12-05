# Banco de dados — IPR SOIFORTES

## Estado inicial
Em 2026-12-05 foi criada a fundação do banco no projeto Supabase `ipr-soifortes` (São Paulo). O banco começou vazio; não houve importação de dados do Conexão Jovem.

## Estrutura criada
- `user_profiles`: perfil básico ligado ao Supabase Auth.
- `staff_members`: equipe administrativa com papéis `admin`, `leader` e `content_editor`.
- `groups`, `participants`, `participant_groups`: cadastro de jovens, grupos e vínculos.
- `participant_access_codes`: hash do código individual; validação/login ainda depende de função backend segura.
- `study_sessions`: encontros e agenda.
- `attendance_records`: presença, ausência e falta justificada, com acesso restrito à liderança.
- `announcements`, `announcement_group_targets`, `announcement_participant_targets`: avisos gerais e direcionados.
- `push_subscriptions`: inscrições de dispositivos para notificações push; envio ainda não implementado.
- `spiritual_contents`: estudos, devocionais, vídeos, pregações, músicas e links externos.

## Segurança
- RLS habilitado em todas as tabelas do schema `public`.
- Não há acesso público anônimo concedido às tabelas.
- Papéis e permissões são consultados em tabela privada de equipe; não confiar em metadados editáveis do usuário.
- Códigos de acesso devem ser armazenados apenas como hash e validados por Edge Function com limitação de tentativas.
- Presença e observações privadas não são dados públicos.
- Push requer envio no backend; chaves privadas nunca devem ir ao navegador.

## Próximas implementações
1. Criar o primeiro administrador de forma controlada após o cadastro Auth.
2. Implementar Edge Functions para criação de participantes, geração/validação de códigos de quatro dígitos e avisos direcionados.
3. Implementar inscrição e envio de push com VAPID no backend.
4. Construir interface web/PWA, agenda e área de estudos.
5. Adicionar chamadas recorrentes e relatórios privados.

## Limitações conhecidas
A estrutura antiga do backend não foi recuperada. Os nomes e campos atuais são uma reconstrução baseada na auditoria do frontend legado, não uma cópia comprovada do schema antigo. Nenhum dado antigo foi migrado.
