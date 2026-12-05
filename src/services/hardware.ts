import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import * as Battery from 'expo-battery';
import { getBackendDevicesInfo } from 'llama.rn';

export type HardwareInfo = {
  os: string;
  osVersion: string;
  deviceName: string;
  cpuArch: string;
  totalRamBytes: number;
  /** JS tarafından gerçek boş RAM okunamaz; güvenli kullanılabilir bellek tahmini */
  usableRamBytes: number;
  totalStorageBytes: number;
  freeStorageBytes: number;
  accelerators: string[];
  gpuLikelySupported: boolean;
  batteryLevel: number | null;
  lowPowerMode: boolean | null;
};

export const GB = 1024 * 1024 * 1024;
export const MB = 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= GB) return `${(bytes / GB).toFixed(2)} GB`;
  return `${Math.round(bytes / MB)} MB`;
}

export async function analyzeHardware(): Promise<HardwareInfo> {
  const totalRam = Device.totalMemory ?? 0;
  // Android'de işletim sistemi ve diğer uygulamalar belleğin büyük kısmını tutar,
  // iOS'ta uygulama başına sınır vardır. Bu yüzden toplam RAM'in yalnızca bir kısmına güveniyoruz.
  const usable = totalRam * (Platform.OS === 'ios' ? 0.42 : 0.5);

  let free = 0;
  let total = 0;
  try { free = await FileSystem.getFreeDiskStorageAsync(); } catch {}
  try { total = await FileSystem.getTotalDiskCapacityAsync(); } catch {}

  const accelerators: string[] = [];
  try {
    const devices = await getBackendDevicesInfo();
    for (const d of devices) accelerators.push(`${d.backend}: ${d.deviceName}`);
  } catch {}
  if (Platform.OS === 'ios' && !accelerators.some((a) => /metal/i.test(a))) accelerators.push('Metal (iOS GPU)');

  let batteryLevel: number | null = null;
  let lowPower: boolean | null = null;
  try {
    const lvl = await Battery.getBatteryLevelAsync();
    batteryLevel = lvl >= 0 ? lvl : null;
  } catch {}
  try { lowPower = await Battery.isLowPowerModeEnabledAsync(); } catch {}

  return {
    os: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    deviceName: Device.modelName ?? 'Bilinmeyen cihaz',
    cpuArch: (Device.supportedCpuArchitectures ?? ['bilinmiyor']).join(', '),
    totalRamBytes: totalRam,
    usableRamBytes: usable,
    totalStorageBytes: total,
    freeStorageBytes: free,
    accelerators,
    gpuLikelySupported: Platform.OS === 'ios',
    batteryLevel,
    lowPowerMode: lowPower,
  };
}
