import { createServer } from 'node:http';

import { format } from 'date-fns';

createServer((_, response) => response.end(format(new Date(), 'HH:mm'))).listen(8080);
