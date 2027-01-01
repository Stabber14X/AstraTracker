import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../constants/tokens';

/**
 * Marks a route or controller as publicly accessible without X-API-Key authentication.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
