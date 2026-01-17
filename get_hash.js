const bcrypt = require('bcryptjs');
const hash = bcrypt.hashSync('hi1!!@@##$$', 10);
console.log(hash);
