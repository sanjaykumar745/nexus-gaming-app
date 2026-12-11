import {
  handlePublicKnockoutList,
  type KnockoutEnvironment,
} from '../../_lib/knockout';

export const onRequestGet: PagesFunction<KnockoutEnvironment> = ({ env }) =>
  handlePublicKnockoutList(env);
