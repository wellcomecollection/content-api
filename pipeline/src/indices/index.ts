import * as addressables from './addressables';
import * as articles from './articles';
import * as events from './events';
import * as venues from './venues';

// handler.ts passes each namespace on whole as indexConfig, which knip can't follow, so their exports are tagged @public
export { addressables, articles, events, venues };
