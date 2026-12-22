import { Platform, StyleSheet } from 'react-native';

import { typography } from '@/theme/typography';

/** Общая оболочка нижних шторок форм и карточек трекера. */
export const trackerSheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
    marginBottom: 8,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 22,
  },
  field: {
    gap: 8,
  },
  fieldLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  datePickerLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    textAlign: 'left',
    fontWeight: '400',
    marginBottom: 8,
  },
  datePickerButton: {
    marginHorizontal: 0,
    paddingVertical: 10,
  },
  datePickerButtonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    textAlign: 'left',
  },
  titleInput: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
  },
  textArea: {
    minHeight: 88,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  attachButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 4,
    borderWidth: 1,
  },
  attachButtonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  saveButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    paddingVertical: 14,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  duration: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 18,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  impressions: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 4,
    borderWidth: 1,
  },
  editButtonText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    paddingVertical: 12,
  },
  deleteButtonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
  },
});
