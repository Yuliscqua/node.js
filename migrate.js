const sequelize = require('./sequelize');
const User = require('./User');
const Session = require('./Session');
const Post = require('./Post');
const Comment = require('./Comment');
const Reaction = require('./Reaction');
const Follow = require('./Follow');
const Hashtag = require('./Hashtag');
const PostHashtag = require('./PostHashtag');

async function createTable() {
  try {
    await sequelize.authenticate();
    console.log('Connexion à la base de données réussie.');
    await sequelize.query('PRAGMA foreign_keys = OFF');
    await User.sync({ force: true });
    await Session.sync({ force: true });
    await Post.sync({ force: true });
    await Comment.sync({ force: true });
    await Reaction.sync({ force: true });
    await Follow.sync({ force: true });
    await Hashtag.sync({ force: true });
    await PostHashtag.sync({ force: true });
    await sequelize.query('PRAGMA foreign_keys = ON');
    console.log('Toutes les tables ont été créées avec succès.');
    await sequelize.close();
  } catch (error) {
    console.error('Erreur lors de la création des tables :', error);
  }
}

if (require.main === module) { createTable(); }
module.exports = { createTable };
