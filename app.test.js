const request = require('supertest');
const { expect } = require('chai');
const app = require('./app');
const User = require('./User');
const Session = require('./Session');
const Post = require('./Post');
const Comment = require('./Comment');
const Reaction = require('./Reaction');
const Follow = require('./Follow');
const Hashtag = require('./Hashtag');
const PostHashtag = require('./PostHashtag');
const sequelize = require('./sequelize');

// ─── Setup ───────────────────────────────────────────────────────────────────

before(async () => {
  await sequelize.authenticate();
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
});

afterEach(async () => {
  await sequelize.query('PRAGMA foreign_keys = OFF');
  await PostHashtag.destroy({ where: {} });
  await Reaction.destroy({ where: {} });
  await Comment.destroy({ where: {} });
  await Follow.destroy({ where: {} });
  await Post.destroy({ where: {} });
  await Hashtag.destroy({ where: {} });
  await Session.destroy({ where: {} });
  await User.destroy({ where: {} });
  await sequelize.query('PRAGMA foreign_keys = ON');
});

after(async () => { await sequelize.close(); });

// ─── Helpers de test ─────────────────────────────────────────────────────────

const signup = (overrides = {}) =>
  request(app).post('/signup').send({ name: 'Alice', email: 'alice@example.com', password: 'pass123', ...overrides });

const login = (overrides = {}) =>
  request(app).post('/login').send({ email: 'alice@example.com', password: 'pass123', ...overrides });

const authFlow = async (overrides = {}) => {
  await signup(overrides);
  const res = await login(overrides);
  return res.body.token;
};

const createPost = (token, overrides = {}) =>
  request(app).post('/posts').set('Authorization', token)
    .send({ title: 'Mon post', content: 'Contenu #test', ...overrides });

const createComment = (token, postId, overrides = {}) =>
  request(app).post('/comments').set('Authorization', token)
    .send({ postId, text: 'Super article !', ...overrides });

// ─── Auth ────────────────────────────────────────────────────────────────────

describe('POST /signup', () => {
  it('crée un utilisateur', async () => {
    const res = await signup();
    expect(res.status).to.equal(201);
    expect(res.body).to.have.property('id');
    expect(res.body.name).to.equal('Alice');
  });
  it('400 si champ manquant', async () => {
    const res = await request(app).post('/signup').send({ name: 'Alice' });
    expect(res.status).to.equal(400);
  });
  it('400 si email invalide', async () => {
    const res = await request(app).post('/signup').send({ name: 'A', email: 'invalid', password: 'x' });
    expect(res.status).to.equal(400);
  });
  it('400 si email déjà utilisé', async () => {
    await signup();
    const res = await signup();
    expect(res.status).to.equal(400);
  });
});

describe('POST /login', () => {
  it('retourne un token', async () => {
    await signup();
    const res = await login();
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('token');
  });
  it('400 si champ manquant', async () => {
    const res = await request(app).post('/login').send({ email: 'alice@example.com' });
    expect(res.status).to.equal(400);
  });
  it('401 si mauvais mot de passe', async () => {
    await signup();
    const res = await login({ email: 'alice@example.com', password: 'wrong' });
    expect(res.status).to.equal(401);
  });
  it('401 si utilisateur inexistant', async () => {
    const res = await login({ email: 'nobody@example.com', password: 'x' });
    expect(res.status).to.equal(401);
  });
});

describe('POST /logout', () => {
  it('déconnecte avec un token valide', async () => {
    const token = await authFlow();
    const res = await request(app).post('/logout').send({ token });
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Logged out successfully');
  });
  it('400 avec un token invalide', async () => {
    const res = await request(app).post('/logout').send({ token: 'invalid' });
    expect(res.status).to.equal(400);
  });
});

// ─── Users ───────────────────────────────────────────────────────────────────

describe('GET /users', () => {
  it('retourne la liste des utilisateurs', async () => {
    await signup();
    const res = await request(app).get('/users');
    expect(res.status).to.equal(200);
    expect(res.body).to.be.an('array').with.lengthOf(1);
  });
});

describe('GET /users/:id', () => {
  it('retourne le profil avec followers/following/posts', async () => {
    const token = await authFlow();
    await createPost(token);
    const users = await request(app).get('/users');
    const userId = users.body[0].id;
    const res = await request(app).get(`/users/${userId}`);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('followersCount');
    expect(res.body).to.have.property('posts');
    expect(res.body.posts).to.have.lengthOf(1);
  });
  it('404 si utilisateur inexistant', async () => {
    const res = await request(app).get('/users/99999');
    expect(res.status).to.equal(404);
  });
});

describe('PUT /users/me', () => {
  it('modifie le nom de l\'utilisateur connecté', async () => {
    const token = await authFlow();
    const res = await request(app).put('/users/me').set('Authorization', token).send({ name: 'Alice New' });
    expect(res.status).to.equal(200);
    expect(res.body.name).to.equal('Alice New');
  });
  it('400 si name absent', async () => {
    const token = await authFlow();
    const res = await request(app).put('/users/me').set('Authorization', token).send({});
    expect(res.status).to.equal(400);
  });
  it('401 sans token', async () => {
    const res = await request(app).put('/users/me').send({ name: 'X' });
    expect(res.status).to.equal(401);
  });
});

// ─── Posts ───────────────────────────────────────────────────────────────────

describe('POST /posts', () => {
  it('crée un post avec hashtags', async () => {
    const token = await authFlow();
    const res = await createPost(token, { content: 'Hello #world #test' });
    expect(res.status).to.equal(201);
    expect(res.body).to.have.property('id');
  });
  it('401 sans token', async () => {
    const res = await request(app).post('/posts').send({ title: 'T', content: 'C' });
    expect(res.status).to.equal(401);
  });
  it('400 si champ manquant', async () => {
    const token = await authFlow();
    const res = await request(app).post('/posts').set('Authorization', token).send({ title: 'T' });
    expect(res.status).to.equal(400);
  });
});

describe('GET /posts', () => {
  it('retourne les posts de l\'utilisateur connecté', async () => {
    const token = await authFlow();
    await createPost(token);
    await createPost(token, { title: 'Post 2', content: 'Contenu 2' });
    const res = await request(app).get('/posts').set('Authorization', token);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(2);
  });
  it('401 sans token', async () => {
    const res = await request(app).get('/posts');
    expect(res.status).to.equal(401);
  });
});

describe('GET /posts/feed', () => {
  it('retourne les posts des utilisateurs suivis', async () => {
    // Alice crée un compte et suit Bob
    const tokenAlice = await authFlow();
    await signup({ name: 'Bob', email: 'bob@example.com', password: 'pass123' });
    const loginBob = await login({ email: 'bob@example.com', password: 'pass123' });
    const tokenBob = loginBob.body.token;

    // Bob publie un post
    await createPost(tokenBob, { title: 'Bob post', content: 'Bob content' });

    // Alice récupère l'id de Bob
    const usersRes = await request(app).get('/users');
    const bob = usersRes.body.find(u => u.email === 'bob@example.com');

    // Alice suit Bob
    await request(app).post(`/follow/${bob.id}`).set('Authorization', tokenAlice);

    // Alice consulte son feed
    const res = await request(app).get('/posts/feed').set('Authorization', tokenAlice);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(1);
    expect(res.body[0].title).to.equal('Bob post');
  });
  it('401 sans token', async () => {
    const res = await request(app).get('/posts/feed');
    expect(res.status).to.equal(401);
  });
});

describe('GET /posts/:id', () => {
  it('retourne un post avec ses commentaires et le nombre de réactions', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    const postId = postRes.body.id;
    await createComment(token, postId);
    const res = await request(app).get(`/posts/${postId}`);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('comments');
    expect(res.body).to.have.property('reactionsCount');
    expect(res.body.comments).to.have.lengthOf(1);
  });
  it('404 si post inexistant', async () => {
    const res = await request(app).get('/posts/99999');
    expect(res.status).to.equal(404);
  });
});

describe('DELETE /posts/:id', () => {
  it('supprime son propre post', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    const res = await request(app).delete(`/posts/${postRes.body.id}`).set('Authorization', token);
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Post deleted');
  });
  it('403 si le post appartient à quelqu\'un d\'autre', async () => {
    const tokenAlice = await authFlow();
    const postRes = await createPost(tokenAlice);
    await signup({ name: 'Bob', email: 'bob@example.com', password: 'pass123' });
    const tokenBob = (await login({ email: 'bob@example.com', password: 'pass123' })).body.token;
    const res = await request(app).delete(`/posts/${postRes.body.id}`).set('Authorization', tokenBob);
    expect(res.status).to.equal(403);
  });
  it('404 si post inexistant', async () => {
    const token = await authFlow();
    const res = await request(app).delete('/posts/99999').set('Authorization', token);
    expect(res.status).to.equal(404);
  });
});

// ─── Comments ────────────────────────────────────────────────────────────────

describe('POST /comments', () => {
  it('crée un commentaire', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    const res = await createComment(token, postRes.body.id);
    expect(res.status).to.equal(201);
    expect(res.body).to.have.property('id');
  });
  it('401 sans token', async () => {
    const res = await request(app).post('/comments').send({ postId: 1, text: 'test' });
    expect(res.status).to.equal(401);
  });
  it('422 si mot banni', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    const res = await createComment(token, postRes.body.id, { text: 'c\'est du spam ici' });
    expect(res.status).to.equal(422);
  });
  it('404 si post inexistant', async () => {
    const token = await authFlow();
    const res = await createComment(token, 99999);
    expect(res.status).to.equal(404);
  });
});

describe('GET /comments/:postId', () => {
  it('retourne les commentaires d\'un post', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    await createComment(token, postRes.body.id);
    await createComment(token, postRes.body.id, { text: 'Un autre commentaire' });
    const res = await request(app).get(`/comments/${postRes.body.id}`);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(2);
  });
  it('404 si post inexistant', async () => {
    const res = await request(app).get('/comments/99999');
    expect(res.status).to.equal(404);
  });
});

describe('DELETE /comments/:id', () => {
  it('supprime son propre commentaire', async () => {
    const token = await authFlow();
    const postRes = await createPost(token);
    const commentRes = await createComment(token, postRes.body.id);
    const res = await request(app).delete(`/comments/${commentRes.body.id}`).set('Authorization', token);
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Comment deleted');
  });
  it('403 si le commentaire appartient à quelqu\'un d\'autre', async () => {
    const tokenAlice = await authFlow();
    const postRes = await createPost(tokenAlice);
    const commentRes = await createComment(tokenAlice, postRes.body.id);
    await signup({ name: 'Bob', email: 'bob@example.com', password: 'pass123' });
    const tokenBob = (await login({ email: 'bob@example.com', password: 'pass123' })).body.token;
    const res = await request(app).delete(`/comments/${commentRes.body.id}`).set('Authorization', tokenBob);
    expect(res.status).to.equal(403);
  });
  it('404 si commentaire inexistant', async () => {
    const token = await authFlow();
    const res = await request(app).delete('/comments/99999').set('Authorization', token);
    expect(res.status).to.equal(404);
  });
});

// ─── Reactions ───────────────────────────────────────────────────────────────

describe('POST /reactions', () => {
  let token, postId, commentId;
  beforeEach(async () => {
    token = await authFlow();
    postId = (await createPost(token)).body.id;
    commentId = (await createComment(token, postId)).body.id;
  });

  it('like un commentaire', async () => {
    const res = await request(app).post('/reactions').set('Authorization', token).send({ postId, commentId });
    expect(res.status).to.equal(201);
    expect(res.body).to.have.property('id');
  });
  it('unlike au deuxième clic', async () => {
    await request(app).post('/reactions').set('Authorization', token).send({ postId, commentId });
    const res = await request(app).post('/reactions').set('Authorization', token).send({ postId, commentId });
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Reaction removed');
  });
  it('401 sans token', async () => {
    const res = await request(app).post('/reactions').send({ postId, commentId });
    expect(res.status).to.equal(401);
  });
  it('401 si post inexistant', async () => {
    const res = await request(app).post('/reactions').set('Authorization', token).send({ postId: 99999, commentId });
    expect(res.status).to.equal(401);
  });
  it('401 si commentaire inexistant', async () => {
    const res = await request(app).post('/reactions').set('Authorization', token).send({ postId, commentId: 99999 });
    expect(res.status).to.equal(401);
  });
});

describe('GET /reactions', () => {
  it('retourne les posts auxquels l\'utilisateur a réagi', async () => {
    const token = await authFlow();
    const postId1 = (await createPost(token)).body.id;
    const postId2 = (await createPost(token, { title: 'Post 2', content: 'Contenu 2' })).body.id;
    const commentId1 = (await createComment(token, postId1)).body.id;
    const commentId2 = (await createComment(token, postId2)).body.id;
    await request(app).post('/reactions').set('Authorization', token).send({ postId: postId1, commentId: commentId1 });
    await request(app).post('/reactions').set('Authorization', token).send({ postId: postId2, commentId: commentId2 });
    const res = await request(app).get('/reactions').set('Authorization', token);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(2);
    expect(res.body.map(p => p.id)).to.include(postId1);
    expect(res.body.map(p => p.id)).to.include(postId2);
  });
  it('401 sans token', async () => {
    const res = await request(app).get('/reactions');
    expect(res.status).to.equal(401);
  });
});

// ─── Follows ─────────────────────────────────────────────────────────────────

describe('Follows', () => {
  let tokenAlice, tokenBob, bobId;

  beforeEach(async () => {
    tokenAlice = await authFlow();
    await signup({ name: 'Bob', email: 'bob@example.com', password: 'pass123' });
    tokenBob = (await login({ email: 'bob@example.com', password: 'pass123' })).body.token;
    const users = await request(app).get('/users');
    bobId = users.body.find(u => u.email === 'bob@example.com').id;
  });

  it('POST /follow/:id - suit un utilisateur', async () => {
    const res = await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    expect(res.status).to.equal(201);
  });
  it('POST /follow/:id - 400 si déjà suivi', async () => {
    await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    const res = await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    expect(res.status).to.equal(400);
  });
  it('POST /follow/:id - 400 si on se suit soi-même', async () => {
    const users = await request(app).get('/users');
    const aliceId = users.body.find(u => u.email === 'alice@example.com').id;
    const res = await request(app).post(`/follow/${aliceId}`).set('Authorization', tokenAlice);
    expect(res.status).to.equal(400);
  });
  it('POST /follow/:id - 404 si utilisateur inexistant', async () => {
    const res = await request(app).post('/follow/99999').set('Authorization', tokenAlice);
    expect(res.status).to.equal(404);
  });
  it('DELETE /follow/:id - se désabonne', async () => {
    await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    const res = await request(app).delete(`/follow/${bobId}`).set('Authorization', tokenAlice);
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Unfollowed successfully');
  });
  it('DELETE /follow/:id - 404 si pas abonné', async () => {
    const res = await request(app).delete(`/follow/${bobId}`).set('Authorization', tokenAlice);
    expect(res.status).to.equal(404);
  });
  it('GET /followers - retourne les followers', async () => {
    await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    const res = await request(app).get('/followers').set('Authorization', tokenBob);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(1);
    expect(res.body[0].email).to.equal('alice@example.com');
  });
  it('GET /following - retourne les following', async () => {
    await request(app).post(`/follow/${bobId}`).set('Authorization', tokenAlice);
    const res = await request(app).get('/following').set('Authorization', tokenAlice);
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(1);
    expect(res.body[0].email).to.equal('bob@example.com');
  });
  it('GET /followers - 401 sans token', async () => {
    const res = await request(app).get('/followers');
    expect(res.status).to.equal(401);
  });
  it('GET /following - 401 sans token', async () => {
    const res = await request(app).get('/following');
    expect(res.status).to.equal(401);
  });
});

// ─── Hashtags ─────────────────────────────────────────────────────────────────

describe('GET /hashtags/:name', () => {
  it('retourne les posts associés à un hashtag', async () => {
    const token = await authFlow();
    await createPost(token, { title: 'Post 1', content: 'Hello #nodejs' });
    await createPost(token, { title: 'Post 2', content: 'Encore #nodejs ici' });
    await createPost(token, { title: 'Post 3', content: 'Sans hashtag' });
    const res = await request(app).get('/hashtags/nodejs');
    expect(res.status).to.equal(200);
    expect(res.body).to.have.lengthOf(2);
  });
  it('404 si hashtag inexistant', async () => {
    const res = await request(app).get('/hashtags/inexistant');
    expect(res.status).to.equal(404);
  });
});

// ─── Search ───────────────────────────────────────────────────────────────────

describe('GET /search', () => {
  it('recherche des utilisateurs et des posts', async () => {
    const token = await authFlow();
    await createPost(token, { title: 'Voyage à Paris', content: 'Belle ville' });
    const res = await request(app).get('/search?q=Paris');
    expect(res.status).to.equal(200);
    expect(res.body).to.have.property('users');
    expect(res.body).to.have.property('posts');
    expect(res.body.posts).to.have.lengthOf(1);
  });
  it('recherche des utilisateurs par nom', async () => {
    await signup();
    const res = await request(app).get('/search?q=Alice');
    expect(res.status).to.equal(200);
    expect(res.body.users).to.have.lengthOf(1);
  });
  it('400 si q absent', async () => {
    const res = await request(app).get('/search');
    expect(res.status).to.equal(400);
  });
});
