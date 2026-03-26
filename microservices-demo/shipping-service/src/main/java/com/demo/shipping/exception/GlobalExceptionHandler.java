package com.demo.shipping.exception;

import com.demo.shipping.dto.ShipmentResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ShipmentResponse handleValidation() {
        return new ShipmentResponse(false, "INVALID", null, "Validation failed");
    }

    @ExceptionHandler(Exception.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    public ShipmentResponse handleOther(Exception ex) {
        return new ShipmentResponse(false, "ERROR", null, ex.getMessage());
    }
}
