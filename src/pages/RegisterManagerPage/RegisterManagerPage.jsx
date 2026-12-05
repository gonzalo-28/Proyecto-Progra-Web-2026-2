// src/pages/RegisterManagerPage/RegisterManagerPage.jsx

import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { obtenerSedes } from '../../services/catalogService';
import AuthCardLayout from '../../components/layout/AuthCardLayout/AuthCardLayout';
import { ROUTES } from '../../components/layout/Navbar/navbarConfig';
import RegisterManagerForm from '../../components/features/auth/RegisterManagerForm';
import StatusCard from '../../components/features/auth/StatusCard';
import ButtonLink from '../../components/ui/Button/ButtonLink';

export default function RegisterManagerPage() {
  const { registro } = useAuth();
  const [correoEnviado, setCorreoEnviado] = useState(null);
  const [sedes, setSedes] = useState([]);

  useEffect(() => {
    let activo = true;
    obtenerSedes()
      .then((lista) => {
        if (activo) setSedes(lista);
      })
      .catch((err) => {
        console.error('Error al cargar sedes:', err);
      });
    return () => {
      activo = false;
    };
  }, []);

  const handleSubmit = async (datos) => {
    const usuario = await registro({ rol: 'encargado', ...datos });
    setCorreoEnviado(usuario.correo);
  };

  if (correoEnviado) {
    return (
      <AuthCardLayout screen="registerManager" width="sm">
        <StatusCard
          variant="pending"
          title="Registro completado"
          message={`Tu cuenta de encargado (${correoEnviado}) ha sido creada en el sistema. Ya puedes iniciar sesión con tus credenciales.`}
          action={
            <ButtonLink to="/login" size="lg" fullWidth>
              Ir a iniciar sesión
            </ButtonLink>
          }
        />
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout screen="registerManager" width="md">
      <RegisterManagerForm onSubmit={handleSubmit} sedes={sedes} cancelTo="/login" />
    </AuthCardLayout>
  );
}