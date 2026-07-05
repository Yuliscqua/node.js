const express = require('express');
const app = express();
const User = require('./User');
const Session = require('./Session');
const Post = require('./Post');
const Comment = require('./Comment');
const Reaction = require('./Reaction');
const Follow = require('./Follow');
const Hashtag = require('./Hashtag');
const PostHashtag = require('./PostHashtag');
const md5 = require('md5');

app.use(express.json());

// ─── Helpers ────────────────────────────────────────────────────────────────

const hashPassword = (password) => md5(password + 'salt');

const BLACKLIST = ['spam', 'insulte', 'interdit'];

const authenticate = async (req, res) => {
  const token = req.headers['authorization'];
  if (!token) { res.status(401).json({ error: 'Token is required' }); return null; }
  const session = await Session.findOne({ where: { token } });
  if (!session) { res.status(401).json({ error: 'Invalid token' }); return null; }
  const user = await User.findByPk(session.userId);
  if (!user) { res.status(401).json({ error: 'User not found' }); return null; }
  return { session, user };
};

const extractHashtags = (text) =>
  (text.match(/#(\w+)/g) || []).map(h => h.slice(1).toLowerCase());

// ─── Auth ────────────────────────────────────────────────────────────────────

app.post('/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'Name, email, and password are required' });
  if (!/\S+@\S+\.\S+/.test(email))
    return res.status(400).json({ error: 'Invalid email format' });
  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) return res.status(400).json({ error: 'Email already in use' });
  try {
    const user = await User.create({ name, email, password: hashPassword(password) });
    res.status(201).json(user);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required' });
  const user = await User.findOne({ where: { email } });
  if (!user || user.password !== hashPassword(password))
    return res.status(401).json({ error: 'Invalid credentials' });
  const token = require('crypto').randomBytes(64).toString('hex');
  const expirationDate = new Date(Date.now() + 60 * 60 * 1000);
  await Session.create({ token, expirationDate, userId: user.id });
  res.json({ token, expirationDate });
});

app.post('/logout', async (req, res) => {
  const { token } = req.body;
  const session = await Session.findOne({ where: { token } });
  if (!session) return res.status(400).json({ error: 'Invalid token' });
  await session.destroy();
  res.json({ message: 'Logged out successfully' });
});

// ─── Users ───────────────────────────────────────────────────────────────────

app.post('/users', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const user = await User.create({ name, email, password: hashPassword(password) });
    res.status(201).json(user);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/users', async (req, res) => {
  try { res.json(await User.findAll()); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/users/:id', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const followersCount = await Follow.count({ where: { followingId: user.id } });
    const followingCount = await Follow.count({ where: { followerId: user.id } });
    const posts = await Post.findAll({ where: { userId: user.id } });
    res.json({ id: user.id, name: user.name, email: user.email, followersCount, followingCount, posts });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.put('/users/me', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    await auth.user.update({ name });
    res.json(auth.user);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

// ─── Posts ───────────────────────────────────────────────────────────────────

app.post('/posts', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const { title, content } = req.body;
  if (!title || !content)
    return res.status(400).json({ error: 'Title and content are required' });
  try {
    const post = await Post.create({ title, content, userId: auth.user.id });
    const tagNames = extractHashtags(content);
    for (const name of tagNames) {
      const [hashtag] = await Hashtag.findOrCreate({ where: { name } });
      await PostHashtag.create({ postId: post.id, hashtagId: hashtag.id });
    }
    res.status(201).json(post);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/posts', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    res.json(await Post.findAll({ where: { userId: auth.user.id } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/posts/feed', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const follows = await Follow.findAll({ where: { followerId: auth.user.id } });
    const followingIds = follows.map(f => f.followingId);
    const posts = await Post.findAll({ where: { userId: followingIds }, order: [['createdAt', 'DESC']] });
    res.json(posts);
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/posts/:id', async (req, res) => {
  try {
    const post = await Post.findByPk(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    const comments = await Comment.findAll({ where: { postId: post.id } });
    const reactionsCount = await Reaction.count({ where: { postId: post.id } });
    res.json({ ...post.toJSON(), comments, reactionsCount });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.delete('/posts/:id', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const post = await Post.findByPk(req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.userId !== auth.user.id) return res.status(403).json({ error: 'Forbidden: not your post' });
    await post.destroy();
    res.json({ message: 'Post deleted' });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Comments ────────────────────────────────────────────────────────────────

app.post('/comments', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const { postId, text } = req.body;
  const bannedWord = BLACKLIST.find(w => text.toLowerCase().includes(w.toLowerCase()));
  if (bannedWord) return res.status(422).json({ error: `Banned word detected: "${bannedWord}"` });
  const post = await Post.findByPk(postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  try {
    const comment = await Comment.create({ text, postId, userId: auth.user.id });
    res.status(201).json(comment);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/comments/:postId', async (req, res) => {
  try {
    const post = await Post.findByPk(req.params.postId);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    res.json(await Comment.findAll({ where: { postId: req.params.postId } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.delete('/comments/:id', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const comment = await Comment.findByPk(req.params.id);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.userId !== auth.user.id) return res.status(403).json({ error: 'Forbidden: not your comment' });
    await comment.destroy();
    res.json({ message: 'Comment deleted' });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Reactions ───────────────────────────────────────────────────────────────

app.post('/reactions', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const { postId, commentId } = req.body;
  const post = await Post.findByPk(postId);
  if (!post) return res.status(401).json({ error: 'Post not found' });
  const comment = await Comment.findByPk(commentId);
  if (!comment) return res.status(401).json({ error: 'Comment not found' });
  try {
    const existing = await Reaction.findOne({ where: { userId: auth.user.id, postId, commentId } });
    if (existing) { await existing.destroy(); return res.status(200).json({ message: 'Reaction removed' }); }
    const reaction = await Reaction.create({ userId: auth.user.id, postId, commentId });
    res.status(201).json(reaction);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/reactions', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const reactions = await Reaction.findAll({ where: { userId: auth.user.id } });
    const postIds = [...new Set(reactions.map(r => r.postId))];
    res.json(await Post.findAll({ where: { id: postIds } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Follows ─────────────────────────────────────────────────────────────────

app.post('/follow/:id', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const followingId = parseInt(req.params.id);
  if (auth.user.id === followingId) return res.status(400).json({ error: 'You cannot follow yourself' });
  const target = await User.findByPk(followingId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const existing = await Follow.findOne({ where: { followerId: auth.user.id, followingId } });
  if (existing) return res.status(400).json({ error: 'Already following' });
  try {
    const follow = await Follow.create({ followerId: auth.user.id, followingId });
    res.status(201).json(follow);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.delete('/follow/:id', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  const followingId = parseInt(req.params.id);
  const follow = await Follow.findOne({ where: { followerId: auth.user.id, followingId } });
  if (!follow) return res.status(404).json({ error: 'Not following this user' });
  try { await follow.destroy(); res.json({ message: 'Unfollowed successfully' }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/followers', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const follows = await Follow.findAll({ where: { followingId: auth.user.id } });
    res.json(await User.findAll({ where: { id: follows.map(f => f.followerId) } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/following', async (req, res) => {
  const auth = await authenticate(req, res);
  if (!auth) return;
  try {
    const follows = await Follow.findAll({ where: { followerId: auth.user.id } });
    res.json(await User.findAll({ where: { id: follows.map(f => f.followingId) } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Hashtags ─────────────────────────────────────────────────────────────────

app.get('/hashtags/:name', async (req, res) => {
  try {
    const hashtag = await Hashtag.findOne({ where: { name: req.params.name.toLowerCase() } });
    if (!hashtag) return res.status(404).json({ error: 'Hashtag not found' });
    const postHashtags = await PostHashtag.findAll({ where: { hashtagId: hashtag.id } });
    res.json(await Post.findAll({ where: { id: postHashtags.map(ph => ph.postId) } }));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Search ───────────────────────────────────────────────────────────────────

app.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
  const { Op } = require('sequelize');
  try {
    const users = await User.findAll({ where: { name: { [Op.like]: `%${q}%` } } });
    const posts = await Post.findAll({
      where: { [Op.or]: [{ title: { [Op.like]: `%${q}%` } }, { content: { [Op.like]: `%${q}%` } }] }
    });
    res.json({ users, posts });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Export ───────────────────────────────────────────────────────────────────

module.exports = app;

if (require.main === module) {
  const PORT = 80;
  app.listen(PORT, () => console.log(`Le serveur Express écoute sur le port ${PORT}`));
}
