const { DataTypes } = require('sequelize');
const sequelize = require('./sequelize');

const Reaction = sequelize.define('Reaction', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'Users', key: 'id' },
  },
  postId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'Posts', key: 'id' },
  },
  commentId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'Comments', key: 'id' },
  },
}, {
  timestamps: true,
  tableName: 'reactions',
});

module.exports = Reaction;
