import {
  handleAdminKnockoutList,
  type KnockoutEnvironment,
} from '../../_lib/knockout';

export const onRequestGet: PagesFunction<KnockoutEnvironment> = ({ request, env }) =>
  handleAdminKnockoutList(request, env);
