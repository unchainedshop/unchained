const fs = require('fs');

const EN_PATH = './src/i18n/en.json';

// The texts in en.json win: some ids are only built at runtime and never
// extracted, and one id can have several default messages in the code.
exports.compile = function (msgs) {
  const texts = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
  const added = [];
  const different = [];

  Object.entries(msgs).forEach(([id, { defaultMessage }]) => {
    if (!(id in texts)) {
      texts[id] = defaultMessage;
      added.push(id);
    } else if (texts[id] !== defaultMessage) {
      different.push(id);
    }
  });

  console.warn(`✅ Added ${added.length} missing texts to en.json.`);
  if (different.length)
    console.warn(
      `⚠️ The code has another default message than en.json for: ${different.join(', ')}`,
    );
  return texts;
};
