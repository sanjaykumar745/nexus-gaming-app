import {
  handleKnockoutScreenshot,
  type KnockoutEnvironment,
} from '../../../_lib/knockout';

export const onRequestGet: PagesFunction<KnockoutEnvironment> = ({
  request,
  env,
  params,
}) => handleKnockoutScreenshot(request, env, params.tournamentId);
