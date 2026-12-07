import {
  WebhookBody,
  WebhookBodyAPIUpdate,
  WebhookType,
} from '@prismicio/types';
import type { APIGatewayProxyEventV2 } from 'aws-lambda/trigger/api-gateway-proxy';
export const isPrismicWebhookPayload = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  requestBody: any
): requestBody is WebhookBody =>
  Object.values(WebhookType).includes(requestBody.type) &&
  'domain' in requestBody &&
  'apiUrl' in requestBody;

export const isPrismicApiUpdate = (
  webhook: WebhookBody
): webhook is WebhookBodyAPIUpdate => webhook.type === 'api-update';

export const wecoPrismicTrigger = (
  event: APIGatewayProxyEventV2
): string | undefined =>
  // Header names are always normalised to lowercase by the time the Lambda sees them
  event.headers['x-weco-prismic-trigger'];
