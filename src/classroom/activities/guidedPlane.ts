import type { ActivityModule } from '../activity';
import { mountPlaneCamera } from './planeCamera';

const mod: ActivityModule = { mount: (ctx) => mountPlaneCamera(ctx, 'guided') };
export default mod;
