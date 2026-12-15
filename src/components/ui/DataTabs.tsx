import { Link } from '@tanstack/react-router'
import { Cloud, HardDrive } from 'lucide-react'
export function DataTabs() {
  return (
    <>
      <h1>Mes données</h1>
      <div className="seg">
        <Link to="/backup">
          <Cloud />
          Google Drive
        </Link>
        <Link to="/import-export">
          <HardDrive />
          Fichiers locaux
        </Link>
      </div>
      <p className="muted">
        Les parties sont enregistrées sur cet appareil. Pour les retrouver ailleurs, restaure une copie
        Drive ou importe un fichier.
      </p>
    </>
  )
}
