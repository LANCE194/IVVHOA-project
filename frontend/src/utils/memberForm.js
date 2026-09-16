const FIELD_MAP = {
  fullName: 'full_name',
  address: 'address',
  phone: 'phone',
  email: 'email',
  householdId: 'household_id',
  status: 'status',
  proxyName: 'proxy_name'
};

export function mapMemberFormToApiPayload(form) {
  const payload = {};
  for (const [camelKey, snakeKey] of Object.entries(FIELD_MAP)) {
    if (camelKey in form) {
      payload[snakeKey] = form[camelKey];
    }
  }
  return payload;
}

export function mapMemberToForm(member) {
  return {
    fullName: member.full_name ?? member.fullName ?? '',
    address: member.address ?? '',
    phone: member.phone ?? '',
    email: member.email ?? '',
    householdId: member.household_id ?? member.householdId ?? '',
    proxyName: member.proxy_name ?? member.proxyName ?? '',
    status: member.status ?? 'active'
  };
}
