package com.wasteplatform.citizen

import com.wasteplatform.citizen.ui.screens.reports.ReportFilter
import com.wasteplatform.citizen.util.Formatters
import com.wasteplatform.citizen.util.Validators
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class ValidatorsTest {

    @Test
    fun emailValidation_acceptsValidAndRejectsInvalid() {
        assertNull(Validators.validateEmail("citizen@waste.local"))
        assertNull(Validators.validateEmail("  amira.ben+ali@example.tn  "))
        assertNotNull(Validators.validateEmail(""))
        assertNotNull(Validators.validateEmail("not-an-email"))
        assertNotNull(Validators.validateEmail("missing@tld"))
    }

    @Test
    fun passwordValidation_enforcesMinimumLength() {
        assertNull(Validators.validatePassword("Citizen123!"))
        assertNull(Validators.validatePassword("12345678"))
        assertNotNull(Validators.validatePassword("short"))
        assertNotNull(Validators.validatePassword(""))
        assertEquals("Password must be at least 8 characters", Validators.validatePassword("1234567"))
    }

    @Test
    fun phoneValidation_isOptionalButValidatedWhenProvided() {
        assertNull(Validators.validatePhone(""))
        assertNull(Validators.validatePhone("   "))
        assertNull(Validators.validatePhone("+216 20 000 000"))
        assertNull(Validators.validatePhone("70123456"))
        assertNotNull(Validators.validatePhone("abc"))
        assertNotNull(Validators.validatePhone("12"))
    }

    @Test
    fun nameValidation_checksPresenceAndLength() {
        assertNull(Validators.validateName("First name", "Amira"))
        assertNotNull(Validators.validateName("First name", " "))
        assertNotNull(Validators.validateName("Last name", "A"))
        assertNotNull(Validators.validateName("Last name", "x".repeat(61)))
    }

    @Test
    fun coordinateValidation_checksRangeAndNumber() {
        assertNull(Validators.validateLatitude("36.8065"))
        assertNull(Validators.validateLatitude("-90"))
        assertNull(Validators.validateLatitude("90"))
        assertNotNull(Validators.validateLatitude("90.1"))
        assertNotNull(Validators.validateLatitude("-91"))
        assertNotNull(Validators.validateLatitude(""))
        assertNotNull(Validators.validateLatitude("abc"))

        assertNull(Validators.validateLongitude("10.1815"))
        assertNull(Validators.validateLongitude("-180"))
        assertNull(Validators.validateLongitude("180"))
        assertNotNull(Validators.validateLongitude("180.5"))
        assertNotNull(Validators.validateLongitude("-180.5"))
        assertNotNull(Validators.validateLongitude("north"))
    }

    @Test
    fun descriptionValidation_capsAt1000Characters() {
        assertNull(Validators.validateDescription("Overflowing bin"))
        assertNull(Validators.validateDescription("x".repeat(1000)))
        assertNotNull(Validators.validateDescription("x".repeat(1001)))
    }
}

class FormattersTest {

    @Test
    fun statusLabels_areHumanReadable() {
        assertEquals("Pending", Formatters.statusLabel("PENDING"))
        assertEquals("Under review", Formatters.statusLabel("UNDER_REVIEW"))
        assertEquals("Validated", Formatters.statusLabel("VALIDATED"))
        assertEquals("Assigned", Formatters.statusLabel("ASSIGNED"))
        assertEquals("In progress", Formatters.statusLabel("IN_PROGRESS"))
        assertEquals("Resolved", Formatters.statusLabel("RESOLVED"))
        assertEquals("Rejected", Formatters.statusLabel("REJECTED"))
        assertEquals("Scheduled", Formatters.statusLabel("SCHEDULED"))
        assertEquals("Cancelled", Formatters.statusLabel("CANCELLED"))
        assertEquals("Unknown", Formatters.statusLabel(null))
    }

    @Test
    fun pointTypeLabels_areMapped() {
        assertEquals("Recycling center", Formatters.pointTypeLabel("RECYCLING_CENTER"))
        assertEquals("Drop-off point", Formatters.pointTypeLabel("DROP_OFF"))
        assertEquals("Waste bin", Formatters.pointTypeLabel("WASTE_BIN"))
    }

    @Test
    fun snippet_shortensLongTextAndNormalisesWhitespace() {
        assertEquals("Overflowing bin", Formatters.snippet("Overflowing bin", 40))
        assertEquals("hello world a…", Formatters.snippet("hello   world again", 13))
        assertEquals(11, Formatters.snippet("x".repeat(50), 10).length)
        assertEquals("", Formatters.snippet(null))
    }

    @Test
    fun snippet_handlesBlankAndShortText() {
        assertEquals("", Formatters.snippet("   "))
        assertEquals("short text", Formatters.snippet("short text", 40))
        assertTrue(Formatters.snippet("a b c", 10).contains("a b c"))
    }

    @Test
    fun coordinateLabel_formatsFiveDecimals() {
        assertEquals("36.80650, 10.18150", Formatters.coordinateLabel(36.8065, 10.1815))
        assertEquals("—", Formatters.coordinateLabel(null, 10.0))
    }

    @Test
    fun calendarDate_parsesIsoDateAndFallsBackToRaw() {
        val formatted = Formatters.formatCalendarDate("2026-12-28")
        assertTrue(formatted.contains("28 Dec 2026"))
        assertEquals("not-a-date", Formatters.formatCalendarDate("not-a-date"))
        assertEquals("—", Formatters.formatCalendarDate(null))
    }

    @Test
    fun campaignDateRange_checksInclusiveWindow() {
        val start = "2026-12-20"
        val end = "2027-01-15"
        assertTrue(Formatters.isDateWithinRange(start, end, LocalDate.of(2026, 12, 26)))
        assertTrue(Formatters.isDateWithinRange(start, end, LocalDate.of(2026, 12, 20)))
        assertTrue(Formatters.isDateWithinRange(start, end, LocalDate.of(2027, 1, 15)))
        assertFalse(Formatters.isDateWithinRange(start, end, LocalDate.of(2026, 12, 19)))
        assertFalse(Formatters.isDateWithinRange(start, end, LocalDate.of(2027, 1, 16)))
        assertFalse(Formatters.isDateWithinRange("bad", end, LocalDate.of(2026, 12, 26)))
        assertFalse(Formatters.isDateWithinRange(start, null, LocalDate.of(2026, 12, 26)))
    }

    @Test
    fun reportFilter_groupsBackendStatuses() {
        assertTrue(ReportFilter.ALL.matches("RESOLVED"))
        assertTrue(ReportFilter.PENDING.matches("PENDING"))
        assertTrue(ReportFilter.PENDING.matches("UNDER_REVIEW"))
        assertFalse(ReportFilter.PENDING.matches("VALIDATED"))
        assertTrue(ReportFilter.IN_PROGRESS.matches("VALIDATED"))
        assertTrue(ReportFilter.IN_PROGRESS.matches("ASSIGNED"))
        assertTrue(ReportFilter.IN_PROGRESS.matches("IN_PROGRESS"))
        assertFalse(ReportFilter.IN_PROGRESS.matches("RESOLVED"))
        assertTrue(ReportFilter.RESOLVED.matches("resolved"))
        assertTrue(ReportFilter.REJECTED.matches("REJECTED"))
        assertFalse(ReportFilter.REJECTED.matches("PENDING"))
    }
}
