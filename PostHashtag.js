const { DataTypes } = require('sequelize');
const sequelize = require('./sequelize');

const PostHashtag = sequelize.define('PostHashtag', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  postId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'Posts', key: 'id' },
  },
  hashtagId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'Hashtags', key: 'id' },
  },
}, {
  timestamps: false,
  tableName: 'post_hashtags',
});

module.exports = PostHashtag;
