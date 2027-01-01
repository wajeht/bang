import { BlockList, isIP } from 'net';

const publicIpv6 = new BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');

const reserved = new BlockList();
for (const [address, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.88.99.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
] as const) {
    reserved.addSubnet(address, prefix, 'ipv4');
}
// Tunnels and documentation ranges within the public IPv6 space.
for (const [address, prefix] of [
    ['2001::', 23],
    ['2001:db8::', 32],
    ['2002::', 16],
    ['3fff::', 20],
] as const) {
    reserved.addSubnet(address, prefix, 'ipv6');
}

/** Everything else belongs to this machine or its network. */
export function isPublicAddress(address: string) {
    const family = isIP(address);
    if (family === 4) return !reserved.check(address, 'ipv4');
    return family === 6 && publicIpv6.check(address, 'ipv6') && !reserved.check(address, 'ipv6');
}
