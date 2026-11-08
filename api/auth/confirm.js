const { createClient } = require('@supabase/supabase-js');

const SUCCESS_REDIRECT_URL = 'https://www.kasivibe.co.za/';

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).send('Method not allowed.');
  }

  const tokenHash = request.query.token_hash;
  const type = request.query.type;
  if (typeof tokenHash !== 'string' || !tokenHash || type !== 'email') {
    return response.status(400).send('This confirmation link is invalid or incomplete.');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabasePublishableKey) {
    console.error('Email confirmation requires SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');
    return response.status(500).send('Email confirmation is temporarily unavailable.');
  }

  const supabase = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });

  if (error) {
    return response.status(400).send('This confirmation link is invalid or expired. Request a new one and try again.');
  }

  return response.redirect(302, SUCCESS_REDIRECT_URL);
};
