# Ativação do ADM

Use somente em um projeto Supabase dedicado ao SSMT. A lista mostra todas as contas de e-mail do projeto e a exclusão remove o login do projeto inteiro.

1. Confirme o backup e a titularidade dos dados. A migração usa o UUID da conta confirmada escolhida pelo administrador, identificada uma única vez. No Supabase, abra Authentication > Users, encontre seu e-mail confirmado e copie o User UID. Substitua COLE_AQUI_O_UUID_DO_ADMIN no SQL Editor. Não publique o UUID no repositório. Se ela não existir, a transação falha. Confira se revisoes, meses_fechados e condutores têm user_id UUID e se não há regras restritivas conflitantes. Revise funções e views com acesso privilegiado.
2. Na Vercel, configure SUPABASE_SERVICE_ROLE_KEY como segredo do servidor para produção. Use a service_role do mesmo projeto. Nunca publique no HTML, GitHub ou chat. A ausência da chave impede a exclusão definitiva.
3. Em janela de manutenção, execute supabase/adm.sql uma única vez no SQL Editor e publique a branch com a função /api. As permissões mudam assim que a transação termina. Contas antigas ficam sem acesso até aprovação e seus registros particulares ficam isolados, sem migração ou exclusão automática.
4. Entre como titular. Em outra sessão crie uma conta de teste e confirme o e-mail. Confira que está bloqueada. Libere em ADM e clique em Verificar acesso. Teste consulta, edição, importação e fechamento de um mês de teste. Confira que somente o titular vê ADM.
5. Revogue o acesso. A política bloqueia novas operações nas três tabelas. A interface revalida ao ganhar foco e a cada minuto. Revogar não apaga dados já exibidos ou impressos. Libere novamente se necessário.
6. Teste a exclusão somente com a conta descartável. A função revoga antes de excluir. Se houver impedimento no Auth, o acesso pode permanecer revogado. Confira se os registros compartilhados continuam com o titular. Registros particulares podem ser apagados em cascata conforme as chaves estrangeiras existentes.

Não reverta apenas o HTML após a migração. Para desfazer, restaure também as permissões e políticas do backup.
