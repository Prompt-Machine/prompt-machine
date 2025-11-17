const bcrypt = require('bcryptjs');

async function genHash() {
    const password = 'TestDemo123!';
    const hash = await bcrypt.hash(password, 10);
    console.log(hash);
}

genHash();
