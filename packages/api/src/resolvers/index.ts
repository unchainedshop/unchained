import {
  GraphQLJSON,
  GraphQLTimestamp,
  GraphQLDateTimeISO,
  GraphQLDate,
  GraphQLLocale,
  GraphQLPhoneNumber,
  GraphQLSafeInt,
} from 'graphql-scalars';
import Query from './queries/index.ts';
import Mutation from './mutations/index.ts';
import Types from './type/index.ts';
import CustomScalars from './scalars/index.ts';

export default {
  ...Types,
  ...CustomScalars,
  JSON: GraphQLJSON,
  Query,
  Mutation,
  DateTimeISO: GraphQLDateTimeISO,
  Date: GraphQLDate,
  Timestamp: GraphQLTimestamp,
  Locale: GraphQLLocale,
  PhoneNumber: GraphQLPhoneNumber,
  SafeInt: GraphQLSafeInt,
} as unknown as Record<string, any>;
