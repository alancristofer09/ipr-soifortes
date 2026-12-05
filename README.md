# IPR SOIFORTES

Aplicativo do ministério de jovens da igreja. Repositório independente do Radar Afiliados IA.

## Princípios
- Prioridade: avisos direcionados, agenda e notificações confiáveis.
- Preservar e evoluir a base do Conexão Jovem, sem descartar funcionalidades úteis.
- Acesso individual por código de 4 dígitos, criado e administrado pela liderança.
- Aplicativo leve, mobile-first e instalável como PWA.
- Usar serviços gratuitos; nenhum upgrade ou consumo pago sem autorização explícita.
- Economizar tráfego com consultas enxutas, paginação, imagens otimizadas e cache criterioso.
- Proteger dados pessoais e presença com permissões e RLS no servidor.
- Conteúdo sugerido por IA só poderá ser publicado após aprovação da liderança.

## Stack
- Frontend: HTML, CSS e JavaScript, mantendo a simplicidade da aplicação original.
- Backend: Supabase independente, projeto `qztqcjgpczxpypfjvkfc`, região São Paulo.
- Hospedagem planejada: GitHub Pages.

## Etapas
1. Auditar o código do Conexão Jovem e seus fluxos.
2. Mapear tabelas, autenticação, funções e notificações antigas.
3. Projetar o banco novo e as políticas RLS antes de criar tabelas.
4. Implementar avisos direcionados, notificações e agenda.
5. Implementar presença por encontro, incluindo participantes sem conta.
6. Preservar estudos, devocionais, mural e demais áreas.
7. Adicionar recursos avançados depois de estabilizar o essencial.

## Segurança e custos
- Nunca colocar segredos no frontend.
- Não reutilizar banco nem credenciais do Radar Afiliados IA.
- Se uma cota gratuita acabar, pausar ou degradar a função com segurança; não ativar plano pago automaticamente.

## Estado
- Repositório criado.
- Projeto Supabase independente ativo.
- Banco novo ainda sem tabelas.
- Código legado do Conexão Jovem disponível para auditoria; ainda não implantado aqui.
