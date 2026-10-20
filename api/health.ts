type VercelRequest = {method?: string};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
};

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({success: false, error: 'Yalnızca GET istekleri desteklenir.'});
  }

  return res.status(200).json({status: 'ok'});
}
