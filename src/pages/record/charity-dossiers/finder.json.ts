import { dossierCatalog } from '../../../lib/dossier-catalog';

export function GET() {
  return Response.json(dossierCatalog());
}
