import {
  handleKnockoutAction,
  type KnockoutEnvironment,
} from '../../_lib/knockout';

export const onRequestPost: PagesFunction<KnockoutEnvironment> = ({
  request,
  env,
  params,
}) => handleKnockoutAction(request, env, params.tournamentId);
