import { useEffect, useState } from "react";
import * as Location from "expo-location";

type DeviceLocationState = {
  latitude?: number;
  longitude?: number;
  loading: boolean;
  error?: string;
};

export function useDeviceLocation() {
  const [state, setState] = useState<DeviceLocationState>({ loading: true });
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    let mounted = true;

    async function getLocation() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();

        if (permission.status !== "granted") {
          if (mounted) {
            setState({ loading: false, error: "Location permission denied." });
          }
          return;
        }

        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });

        if (!mounted) return;

        setState({
          loading: false,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        });
      } catch (error) {
        if (!mounted) return;

        setState({
          loading: false,
          error: error instanceof Error ? error.message : "Failed to fetch location"
        });
      }
    }

    getLocation();

    return () => {
      mounted = false;
    };
  }, [refreshToken]);

  return {
    ...state,
    refreshLocation: () => {
      setState((current) => ({ ...current, loading: true, error: undefined }));
      setRefreshToken((current) => current + 1);
    }
  };
}
